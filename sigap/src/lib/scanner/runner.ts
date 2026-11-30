import "server-only";

import { prisma } from "@/lib/prisma";
import { SLA_DAYS, OPEN_VULN_STATUSES } from "@/lib/constants";
import { assertScannableUrl } from "./ssrf";
import { fingerprintOf, runBuiltinChecks } from "./checks";
import { cbhAvailability, runCbhRecon, type CbhItem } from "./cbh";
import { crawlSite } from "./crawl";
import { runInjectionChecks } from "./injection";
import { runHeadlessChecks } from "./browser";
import { loadScannerConfig } from "./config";
import { decryptJson } from "./crypto";
import { runSecretChecks } from "./secrets";
import { runPlatformChecks } from "./platform";
import { runOpenApiChecks } from "./openapi";
import { runLoginHardeningChecks } from "./login-hardening";
import { runRedirectChecks } from "./confirm";
import { runAuthReplay, type AuthReplayOptions } from "./auth-replay";
import { performLogin, type LoginOptions } from "./auth-scan";
import { runNucleiChecks } from "./nuclei";
import { diffSnapshots, parseSnapshot, snapshotFromFindings } from "./diff";
import { emptySeverityCounts, type Finding, type ScanProfile, type Severity } from "./types";

const running = new Set<string>();
const MAX_LOG_CHARS = 24_000;
const CLOSED_STATUSES = ["CLOSED", "ACCEPTED"];

function severityOf(f: Finding): Severity {
  return f.severity;
}

async function uniqueVulnCode(year: number): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const code = `VULN-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.vulnerability.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `VULN-${year}-${Date.now().toString(36).toUpperCase()}`;
}

type LogSink = {
  log: (msg: string) => void;
  flush: () => Promise<void>;
};

/**
 * Execute a queued scan job end-to-end and persist its findings.
 *
 * Runs in the current Node process (self-hosted deployment). The route handler
 * kicks it off without blocking the response; the client polls job status.
 */
export async function executeScan(jobId: string): Promise<void> {
  if (running.has(jobId)) return;
  running.add(jobId);
  const startedAt = Date.now();

  try {
    const job = await prisma.scanJob.findUnique({
      where: { id: jobId },
      include: { application: { include: { opd: true } } },
    });
    if (!job) return;
    if (job.status === "DONE" || job.status === "CANCELLED") return;

    const lines: string[] = [];
    const sink: LogSink = {
      log: (msg: string) => {
        const stamp = new Date().toISOString().slice(11, 19);
        lines.push(`[${stamp}] ${msg}`);
      },
      flush: async () => {
        let text = lines.join("\n");
        if (text.length > MAX_LOG_CHARS) text = `...\n${text.slice(-MAX_LOG_CHARS)}`;
        await prisma.scanJob.update({ where: { id: jobId }, data: { log: text } }).catch(() => {});
      },
    };

    await prisma.scanJob.update({
      where: { id: jobId },
      data: { status: "RUNNING", startedAt: new Date(), error: null, log: "" },
    });

    const profile = job.profile as ScanProfile;
    const purpose = (job.purpose || "MANUAL").toUpperCase();
    const config = await loadScannerConfig();
    sink.log(`Memulai pemindaian ${job.code} · profil ${profile}${purpose !== "MANUAL" ? ` · ${purpose}` : ""}`);
    sink.log(`Target: ${job.target}`);
    if (profile === "DEEP") {
      sink.log(
        `Modul mendalam: secret=${config.enableSecrets ? "on" : "off"}, platform=${config.enablePlatform ? "on" : "off"}, ` +
          `openapi=${config.enableOpenapi ? "on" : "off"}, redirect=${config.enableRedirect ? "on" : "off"}, ` +
          `auth-replay=${config.enableAuthReplay ? "on" : "off"}, login-hardening=${config.enableLoginHardening ? "on" : "off"}, ` +
          `nuclei=${config.enableNuclei ? "on" : "off"}`,
      );
    }
    await sink.flush();

    // Validate the target before any request (SSRF guard, scheme check).
    await assertScannableUrl(job.target);

    const allowedPrivate = process.env.SCANNER_ALLOW_PRIVATE === "true";
    if (allowedPrivate) sink.log("SCANNER_ALLOW_PRIVATE=true — target privat/internal diizinkan.");

    const findings: Finding[] = [];
    const engines: string[] = [];
    const modules: string[] = [];

    try {
      const builtin = await runBuiltinChecks({
        target: job.target,
        profile,
        appEnv: job.application.environment,
        log: sink.log,
      });
      findings.push(...builtin);
      engines.push("builtin");
    } catch (e) {
      sink.log(`Cek pasif gagal: ${(e as Error).message}`);
      await sink.flush();
      // A base-connectivity failure is fatal for the scan.
      throw e;
    }
    await sink.flush();

    if (profile === "DEEP") {
      let surfaces: CbhItem[] = [];

      const avail = cbhAvailability();
      if (avail.ok) {
        try {
          const cbh = await runCbhRecon(job.target, sink.log);
          findings.push(...cbh.findings);
          surfaces = cbh.items;
          if (cbh.findings.length || cbh.items.length) engines.push("claude-bughunter");
          modules.push("recon");
        } catch (e) {
          sink.log(`Adapter Claude-BugHunter error (diabaikan): ${(e as Error).message}`);
        }
      } else {
        sink.log(`Profil DEEP diminta tetapi adapter tidak tersedia: ${avail.reason}`);
      }
      await sink.flush();

      // Optional authenticated session: log in first so the crawl and the active
      // tests operate on the logged-in surface. The cookie is kept in memory only.
      let authHeaders: Record<string, string> = {};
      const authSeeds: string[] = [];
      if (config.enableAuthScan) {
        let stored: { login?: string } | null = null;
        try {
          stored = job.options ? (JSON.parse(job.options) as { login?: string }) : null;
        } catch {
          stored = null;
        }
        const loginOptions = stored?.login ? decryptJson<LoginOptions>(stored.login) : null;
        if (!loginOptions) {
          sink.log("Scan ber-autentikasi aktif, tetapi tidak ada kredensial login tersimpan — dilewati.");
        } else {
          const login = await performLogin({ options: loginOptions, target: job.target, log: sink.log });
          if (login.ok) {
            authHeaders = { Cookie: login.cookie };
            if (login.landingUrl) authSeeds.push(login.landingUrl);
            modules.push("auth-login");
            engines.push("auth-scan");
          } else {
            sink.log(`Scan ber-autentikasi: login gagal — ${login.detail}. Melanjutkan tanpa sesi.`);
          }
        }
      } else {
        sink.log("Scan ber-autentikasi dimatikan oleh Super Admin.");
      }
      await sink.flush();

      // Same-origin crawler: discovers pages, forms and query parameters that
      // feed the redirect module now and active testing later. Read-only.
      const crawl = await crawlSite({ target: job.target, config, log: sink.log, headers: authHeaders, seeds: authSeeds }).catch((e) => {
        sink.log(`Crawler gagal (diabaikan): ${(e as Error).message}`);
        return null;
      });
      if (crawl && crawl.pages.length > 0) {
        modules.push("crawl");
        engines.push("crawler");
      }
      const crawlSurfaces: { url?: string; param?: string; source?: string }[] = [];
      if (crawl) {
        for (const query of crawl.queries) {
          for (const param of query.params) {
            crawlSurfaces.push({ url: query.pageUrl, param, source: "crawler" });
          }
        }
      }
      await sink.flush();

      // Each confirmed-finding module is isolated: one failure must not abort the scan.
      const runModule = async (name: string, fn: () => Promise<Finding[]>): Promise<Finding[]> => {
        try {
          const found = await fn();
          findings.push(...found);
          modules.push(name);
          sink.log(`Modul ${name}: ${found.length} temuan.`);
          await sink.flush();
          return found;
        } catch (e) {
          sink.log(`Modul ${name} gagal (diabaikan): ${(e as Error).message}`);
          await sink.flush();
          return [];
        }
      };

      if (config.enableSecrets) {
        await runModule("secrets", () => runSecretChecks({ target: job.target, config, log: sink.log }));
      } else {
        sink.log("Modul secrets dimatikan oleh Super Admin.");
      }

      if (config.enablePlatform) {
        await runModule("platform", () => runPlatformChecks({ target: job.target, config, log: sink.log }));
      } else {
        sink.log("Modul platform dimatikan oleh Super Admin.");
      }

      if (config.enableOpenapi) {
        await runModule("openapi", () => runOpenApiChecks({ target: job.target, config, log: sink.log }));
      } else {
        sink.log("Modul openapi dimatikan oleh Super Admin.");
      }

      if (config.enableLoginHardening) {
        await runModule("login-hardening", () => runLoginHardeningChecks({ target: job.target, log: sink.log }));
      } else {
        sink.log("Cek login hardening dimatikan oleh Super Admin.");
      }

      if (config.enableActiveTesting) {
        await runModule("injection", () =>
          runInjectionChecks({
            target: job.target,
            crawl,
            config,
            allowed: job.application.allowActiveScan,
            log: sink.log,
            headers: authHeaders,
          }),
        );
      } else {
        sink.log("Uji injeksi aktif dimatikan oleh Super Admin.");
      }

      if (config.enableHeadless) {
        await runModule("headless", () =>
          runHeadlessChecks({
            target: job.target,
            crawl,
            config,
            allowed: job.application.allowActiveScan,
            log: sink.log,
            headers: authHeaders,
          }),
        );
      } else {
        sink.log("Headless browser dimatikan oleh Super Admin.");
      }

      if (config.enableRedirect) {
        await runModule("redirect", () =>
          runRedirectChecks({ target: job.target, surfaces: [...surfaces, ...crawlSurfaces], config, log: sink.log }),
        );
      } else {
        sink.log("Modul open-redirect dimatikan oleh Super Admin.");
      }

      if (config.enableAuthReplay) {
        let stored: { auth?: string } | null = null;
        try {
          stored = job.options ? (JSON.parse(job.options) as { auth?: string }) : null;
        } catch {
          stored = null;
        }
        const authOptions = stored?.auth ? decryptJson<AuthReplayOptions>(stored.auth) : null;
        if (!authOptions) {
          sink.log("Modul auth-replay aktif, tetapi tidak ada sesi uji tersimpan pada pekerjaan ini — dilewati.");
        } else {
          await runModule("auth-replay", () =>
            runAuthReplay({ target: job.target, options: authOptions, config, log: sink.log }),
          );
        }
      } else {
        sink.log("Modul auth-replay (IDOR/BOLA) dimatikan oleh Super Admin.");
      }

      if (config.enableNuclei) {
        const nuc = await runModule("nuclei", () => runNucleiChecks({ target: job.target, config, log: sink.log }));
        if (nuc.length) engines.push("nuclei");
      } else {
        sink.log("Modul Nuclei dimatikan oleh Super Admin.");
      }
    }
    await sink.flush();

    // De-duplicate within the run and against active findings already tracked.
    const existing = await prisma.vulnerability.findMany({
      where: { applicationId: job.applicationId, fingerprint: { not: null } },
      select: { fingerprint: true, status: true },
    });
    const blocking = new Set(
      existing.filter((v) => !CLOSED_STATUSES.includes(v.status)).map((v) => (v.fingerprint ?? "").toLowerCase()),
    );

    // Disposition/tuning rules set by staff on a finding. Suppressed (false
    // positive) and accepted-risk fingerprints are never recreated; a severity
    // override is applied to newly persisted findings.
    const rules = await prisma.findingRule.findMany({
      where: { applicationId: job.applicationId },
      select: { fingerprint: true, action: true, severityOverride: true },
    });
    const suppressed = new Set<string>();
    const accepted = new Set<string>();
    const severityOverride = new Map<string, Severity>();
    for (const r of rules) {
      const fp = r.fingerprint.toLowerCase();
      if (r.action === "SUPPRESS") suppressed.add(fp);
      else if (r.action === "ACCEPT") accepted.add(fp);
      else if (r.action === "SEVERITY" && r.severityOverride) severityOverride.set(fp, r.severityOverride);
    }

    const seen = new Set<string>();
    const fresh: Finding[] = [];
    let duplicates = 0;
    let suppressedSkipped = 0;
    let acceptedSkipped = 0;
    for (const f of findings) {
      const fp = (f.fingerprint || fingerprintOf(f.title, f.category)).toLowerCase();
      if (suppressed.has(fp)) {
        suppressedSkipped++;
        continue;
      }
      if (accepted.has(fp)) {
        acceptedSkipped++;
        continue;
      }
      if (blocking.has(fp) || seen.has(fp)) {
        duplicates++;
        continue;
      }
      seen.add(fp);
      const override = severityOverride.get(fp);
      fresh.push(override ? { ...f, fingerprint: fp, severity: override } : { ...f, fingerprint: fp });
    }
    if (duplicates) sink.log(`${duplicates} temuan identik dengan yang sudah tercatat — dilewati.`);
    if (suppressedSkipped) sink.log(`${suppressedSkipped} temuan dilewati karena ditandai false-positive.`);
    if (acceptedSkipped) sink.log(`${acceptedSkipped} temuan dilewati karena risikonya sudah diterima.`);

    // Persist new findings as Vulnerability rows.
    const year = new Date().getFullYear();
    const counts = emptySeverityCounts();
    let created = 0;
    for (const f of fresh) {
      const code = await uniqueVulnCode(year);
      const cvss = typeof f.cvss === "number" && Number.isFinite(f.cvss) ? f.cvss : null;
      await prisma.vulnerability.create({
        data: {
          code,
          title: f.title,
          category: f.category,
          cwe: f.cwe ?? null,
          cvss,
          severity: f.severity,
          status: "NEW",
          surface: f.surface ?? job.target,
          description: f.description ?? null,
          impact: f.impact ?? null,
          evidence: f.evidence ?? null,
          remediation: f.remediation ?? null,
          reference: f.reference ?? null,
          tags: f.tags?.join(", ") ?? null,
          publishedAt: new Date(),
          dueDate: new Date(Date.now() + (SLA_DAYS[f.severity] ?? 30) * 86400000),
          applicationId: job.applicationId,
          scanJobId: job.id,
          source: "SCAN",
          fingerprint: f.fingerprint,
          assigneeId: job.triggeredById ?? null,
        },
      });
      counts[severityOf(f)] += 1;
      created++;
    }

    // --- Cross-scan snapshot, diff and verification (Phase 1) ---
    const snapshot = snapshotFromFindings(findings, { profile, purpose });
    const previous = await prisma.scanJob.findFirst({
      where: {
        applicationId: job.applicationId,
        status: "DONE",
        id: { not: job.id },
        snapshot: { not: null },
      },
      orderBy: [{ finishedAt: "desc" }, { createdAt: "desc" }],
      select: { id: true, code: true, snapshot: true },
    });
    const previousSnapshot = parseSnapshot(previous?.snapshot);
    const diff = diffSnapshots(snapshot, previousSnapshot);

    // A verification scan may only auto-close findings when the target was
    // actually reachable over HTTPS; otherwise a TLS/handshake failure would look
    // like "everything was fixed".
    const baseReachable = !lines.some((l) => l.includes("Koneksi HTTPS ditolak"));
    let verifiedCount = 0;
    if (purpose === "VERIFY" && previousSnapshot && baseReachable) {
      const currentFps = new Set(snapshot.detected.map((d) => d.fp));
      const resolvedFps = diff.resolved.map((d) => d.fp).filter((fp) => !currentFps.has(fp));
      if (resolvedFps.length) {
        const open = await prisma.vulnerability.findMany({
          where: {
            applicationId: job.applicationId,
            fingerprint: { in: resolvedFps },
            status: { notIn: ["CLOSED", "ACCEPTED"] },
          },
          select: { id: true },
        });
        if (open.length) {
          await prisma.vulnerability.updateMany({
            where: { id: { in: open.map((v) => v.id) } },
            data: { status: "VERIFIED", verifiedAt: new Date() },
          });
          verifiedCount = open.length;
          sink.log(`Verifikasi: ${verifiedCount} temuan tidak terdeteksi lagi → status Terverifikasi.`);
        }
      }
    }

    if (previousSnapshot) {
      sink.log(
        `Perbandingan dengan ${previous?.code}: ${diff.newFindings.length} baru, ` +
          `${diff.resolved.length} tidak terdeteksi, ${diff.persisting.length} tetap.`,
      );
    } else {
      sink.log("Tidak ada pemindaian selesai sebelumnya — snapshot ini menjadi baseline.");
    }

    const durationMs = Date.now() - startedAt;
    const summary = {
      total: created,
      duplicatesSkipped: duplicates,
      suppressedSkipped,
      acceptedSkipped,
      bySeverity: counts,
      engines,
      modules,
      profile,
      purpose,
      verifiedCount,
      diff: previousSnapshot
        ? {
            previousCode: previous?.code ?? null,
            newCount: diff.newFindings.length,
            resolvedCount: diff.resolved.length,
            persistingCount: diff.persisting.length,
          }
        : null,
      duplicatedNote: duplicates > 0 ? "Sebagian temuan sudah tercatat sebelumnya." : null,
    };

    sink.log(
      `Selesai: ${created} temuan baru tersimpan (${duplicates} duplikat, ${suppressedSkipped} false-positive, ` +
        `${acceptedSkipped} risiko diterima — dilewati) dalam ${(durationMs / 1000).toFixed(1)}s.`,
    );
    sink.log(`Mesin: ${engines.join(" + ") || "builtin"}`);

    // The identities for authenticated replay are only needed while the scan runs.
    // Once it succeeds, drop the encrypted blob so session cookies do not linger in
    // the database longer than necessary. A failed job keeps them so it can be retried.
    if (job.options?.includes('"auth"') || job.options?.includes('"login"')) {
      try {
        const opts = JSON.parse(job.options) as Record<string, unknown>;
        let cleared = false;
        if (opts.auth) {
          delete opts.auth;
          cleared = true;
        }
        if (opts.login) {
          delete opts.login;
          cleared = true;
        }
        if (cleared) {
          await prisma.scanJob.update({ where: { id: jobId }, data: { options: JSON.stringify(opts) } });
          sink.log("Sesi/kredensial uji terautentikasi dihapus dari basis data setelah pemindaian selesai.");
        }
      } catch {
        /* options not JSON — nothing to clear */
      }
    }

    let logText = lines.join("\n");
    if (logText.length > MAX_LOG_CHARS) logText = `...\n${logText.slice(-MAX_LOG_CHARS)}`;

    await prisma.scanJob.update({
      where: { id: jobId },
      data: {
        status: "DONE",
        findingsCount: created,
        durationMs,
        finishedAt: new Date(),
        summary: JSON.stringify(summary),
        snapshot: JSON.stringify(snapshot),
        previousJobId: previous?.id ?? null,
        verifiedCount,
        engine: engines.join("+") || "builtin",
        log: logText,
        error: null,
      },
    });

    await prisma.activityLog.create({
      data: {
        action: "Pemindaian keamanan selesai",
        detail:
          `${job.code} · ${job.application.name} · ${created} temuan baru` +
          (verifiedCount ? ` · ${verifiedCount} temuan terverifikasi` : ""),
        userId: job.triggeredById ?? null,
        icon: "scan",
        entity: "scan",
        entityId: job.id,
      },
    });

    // Notify the OPD that owns the application (one consolidated notification).
    const opdUsers = await prisma.user.findMany({ where: { opdId: job.application.opdId, isActive: true }, select: { id: true } });
    if (opdUsers.length && created > 0) {
      const critical = counts.CRITICAL + counts.HIGH;
      await prisma.notification.createMany({
        data: opdUsers.map((u) => ({
          title: "Hasil pemindaian keamanan",
          message:
            `${created} temuan pada ${job.application.name}` +
            (critical ? `, termasuk ${critical} temuan kritis/tinggi.` : ".") +
            " Buka detail untuk meninjau dan memperbaiki.",
          type: critical ? "critical" : "warning",
          // OPD cannot open /scans (staff-only); link to their application's findings tab.
          link: `/applications/${job.applicationId}?tab=temuan`,
          userId: u.id,
        })),
      });
    }
  } catch (e) {
    const durationMs = Date.now() - startedAt;
    const message = (e as Error).message || "Kesalahan tidak diketahui";
    await prisma.scanJob
      .update({
        where: { id: jobId },
        data: {
          status: "FAILED",
          error: message.slice(0, 2000),
          durationMs,
          finishedAt: new Date(),
        },
      })
      .catch(() => {});
    await prisma.activityLog
      .create({
        data: {
          action: "Pemindaian keamanan gagal",
          detail: message.slice(0, 500),
          icon: "alert-triangle",
          entity: "scan",
          entityId: jobId,
        },
      })
      .catch(() => {});
  } finally {
    running.delete(jobId);
  }
}

export function isScanRunning(jobId: string): boolean {
  return running.has(jobId);
}

export function openStatusList() {
  return [...OPEN_VULN_STATUSES];
}