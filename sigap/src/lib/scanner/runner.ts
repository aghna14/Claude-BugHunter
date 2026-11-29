import "server-only";

import { prisma } from "@/lib/prisma";
import { SLA_DAYS, OPEN_VULN_STATUSES } from "@/lib/constants";
import { assertScannableUrl } from "./ssrf";
import { fingerprintOf, runBuiltinChecks } from "./checks";
import { cbhAvailability, runCbhRecon } from "./cbh";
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
    sink.log(`Memulai pemindaian ${job.code} · profil ${profile}`);
    sink.log(`Target: ${job.target}`);
    await sink.flush();

    // Validate the target before any request (SSRF guard, scheme check).
    await assertScannableUrl(job.target);

    const allowedPrivate = process.env.SCANNER_ALLOW_PRIVATE === "true";
    if (allowedPrivate) sink.log("SCANNER_ALLOW_PRIVATE=true — target privat/internal diizinkan.");

    const findings: Finding[] = [];
    const engines: string[] = [];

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
      // A base-connectivity failure is fatal for the scan.
      throw e;
    }
    await sink.flush();

    if (profile === "DEEP") {
      const avail = cbhAvailability();
      if (avail.ok) {
        try {
          const cbh = await runCbhRecon(job.target, sink.log);
          findings.push(...cbh);
          if (cbh.length) engines.push("claude-bughunter");
        } catch (e) {
          sink.log(`Adapter Claude-BugHunter error (diabaikan): ${(e as Error).message}`);
        }
      } else {
        sink.log(`Profil DEEP diminta tetapi adapter tidak tersedia: ${avail.reason}`);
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
    const seen = new Set<string>();
    const fresh: Finding[] = [];
    let duplicates = 0;
    for (const f of findings) {
      const fp = (f.fingerprint || fingerprintOf(f.title, f.category)).toLowerCase();
      if (blocking.has(fp) || seen.has(fp)) {
        duplicates++;
        continue;
      }
      seen.add(fp);
      fresh.push({ ...f, fingerprint: fp });
    }
    if (duplicates) sink.log(`${duplicates} temuan identik dengan yang sudah tercatat — dilewati.`);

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

    const durationMs = Date.now() - startedAt;
    const summary = {
      total: created,
      duplicatesSkipped: duplicates,
      bySeverity: counts,
      engines,
      profile,
      duplicatedNote: duplicates > 0 ? "Sebagian temuan sudah tercatat sebelumnya." : null,
    };

    sink.log(`Selesai: ${created} temuan baru tersimpan (${duplicates} duplikat dilewati) dalam ${(durationMs / 1000).toFixed(1)}s.`);
    sink.log(`Mesin: ${engines.join(" + ") || "builtin"}`);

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
        engine: engines.join("+") || "builtin",
        log: logText,
        error: null,
      },
    });

    await prisma.activityLog.create({
      data: {
        action: "Pemindaian keamanan selesai",
        detail: `${job.code} · ${job.application.name} · ${created} temuan baru`,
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