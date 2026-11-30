import "server-only";

import path from "node:path";
import { existsSync } from "node:fs";
import { fingerprintOf } from "./checks";
import { runProcess } from "./process";
import type { ScannerConfig } from "./config";
import type { Finding, Severity } from "./types";

/**
 * Nuclei adapter (Phase 1).
 *
 * Nuclei is a template-driven, read-only scanner. We run it with:
 *   - a fixed severity filter,
 *   - intrusive / fuzzing / file / headless tags excluded,
 *   - no interactsh (so no OOB callbacks leave the host),
 *   - a hard timeout and a conservative rate limit.
 *
 * The target has already passed `assertScannableUrl` before this module runs.
 * When the binary is absent the scan continues normally; the module simply
 * reports that it is unavailable and returns no findings.
 */

const SEVERITY_MAP: Record<string, Severity> = {
  critical: "CRITICAL",
  high: "HIGH",
  medium: "MEDIUM",
  low: "LOW",
  info: "INFO",
};

const EXCLUDE_TAGS = "intrusive,dos,fuzz,brute-force,default-login,file,headless";

/**
 * Repo-local tools directory that ships the Nuclei binary and templates
 * (`tools/nuclei/`). Resolved against the server's working directory so a
 * self-hosted deployment works without putting Nuclei on PATH.
 */
function toolsDir(): string {
  return path.join(process.cwd(), "tools", "nuclei");
}

/** Candidate binary names inside the bundled tools directory, OS-appropriate first. */
function bundledBinCandidates(): string[] {
  const dir = toolsDir();
  return process.platform === "win32"
    ? [path.join(dir, "nuclei.exe"), path.join(dir, "nuclei")]
    : [path.join(dir, "nuclei"), path.join(dir, "nuclei.exe")];
}

/** Templates directory shipped in the repo, when present (null otherwise). */
export function bundledTemplatesDir(): string | null {
  const dir = path.join(toolsDir(), "templates");
  return existsSync(dir) ? dir : null;
}

type NucleiInfo = {
  name?: string;
  severity?: string;
  description?: string;
  remediation?: string;
  reference?: string[] | string;
  tags?: string[] | string;
  classification?: {
    "cwe-id"?: string[] | string;
    cve?: string[] | string;
  };
};

type NucleiResult = {
  "template-id"?: string;
  templateID?: string;
  info?: NucleiInfo;
  "matched-at"?: string;
  matchedAt?: string;
  host?: string;
  url?: string;
  "matcher-name"?: string;
};

export type NucleiAvailability = { ok: boolean; bin: string; reason?: string };

let probeCache: { at: number; result: { ok: boolean; detail: string } } | null = null;

/**
 * Probe `nuclei -version` for the settings status panel. Cached for a minute so
 * loading the page does not repeatedly spawn the binary.
 */
export async function probeNuclei(bin: string): Promise<{ ok: boolean; detail: string }> {
  const now = Date.now();
  if (probeCache && now - probeCache.at < 60_000) return probeCache.result;
  const availability = nucleiAvailability(bin);
  if (!availability.ok) {
    const result = { ok: false, detail: availability.reason ?? "tidak tersedia" };
    probeCache = { at: now, result };
    return result;
  }
  const res = await runProcess(availability.bin, ["-version"], 5000);
  const text = `${res.stdout}\n${res.stderr}`.trim();
  if (res.code !== 0 || !text) {
    const result = { ok: false, detail: "binary tidak dapat dijalankan" };
    probeCache = { at: now, result };
    return result;
  }
  const firstLine = text.split(/\r?\n/).find((line) => line.trim())?.trim().slice(0, 80) ?? "aktif";
  const result = { ok: true, detail: firstLine };
  probeCache = { at: now, result };
  return result;
}

/**
 * Cheap availability probe. An absolute path is checked on disk; a bare command
 * name is assumed to be on PATH and any failure is handled when it is spawned.
 */
export function nucleiAvailability(bin: string): NucleiAvailability {
  const resolved = (bin || "nuclei").trim();
  if (!resolved) return { ok: false, bin: "nuclei", reason: "Nama binary Nuclei kosong." };

  // 1. Absolute path configured by the Super Admin wins.
  if (path.isAbsolute(resolved)) {
    if (!existsSync(resolved)) return { ok: false, bin: resolved, reason: `Binary tidak ditemukan di ${resolved}.` };
    return { ok: true, bin: resolved };
  }

  // 2. An explicit relative path is resolved against the working directory.
  if (resolved.includes("/") || resolved.includes("\\")) {
    const abs = path.resolve(process.cwd(), resolved);
    if (!existsSync(abs)) return { ok: false, bin: abs, reason: `Binary tidak ditemukan di ${abs}.` };
    return { ok: true, bin: abs };
  }

  // 3. A bare command name prefers the binary bundled in the repo, then PATH.
  for (const candidate of bundledBinCandidates()) {
    if (existsSync(candidate)) return { ok: true, bin: candidate };
  }
  return { ok: true, bin: resolved };
}

function asString(value: string[] | string | undefined): string | undefined {
  if (Array.isArray(value)) return value.find((v) => typeof v === "string" && v.trim())?.trim();
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

function cweOf(info: NucleiInfo | undefined): string | undefined {
  const raw = asString(info?.classification?.["cwe-id"]);
  if (!raw) return undefined;
  const match = raw.match(/cwe[-_ ]?(\d+)/i);
  return match ? `CWE-${match[1]}` : raw;
}

function tagsOf(info: NucleiInfo | undefined): string[] {
  const raw = info?.tags;
  if (Array.isArray(raw)) return raw.filter((t) => typeof t === "string").slice(0, 12);
  if (typeof raw === "string") return raw.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12);
  return [];
}

function referenceOf(info: NucleiInfo | undefined): string | undefined {
  return asString(info?.reference);
}

function mapResult(result: NucleiResult): Finding | null {
  const templateId = (result["template-id"] ?? result.templateID ?? "").trim();
  if (!templateId) return null;
  const info = result.info ?? {};
  const name = (info.name ?? templateId).trim();
  const surface = (result["matched-at"] ?? result.matchedAt ?? result.url ?? result.host ?? "").trim();
  if (!surface) return null;

  const rawSeverity = (info.severity ?? "info").toLowerCase();
  const severity = SEVERITY_MAP[rawSeverity] ?? "INFO";
  const tags = tagsOf(info);
  const isCve = /^cves\//i.test(templateId) || tags.includes("cve") || Boolean(info.classification?.cve);
  const category = isCve
    ? "A06:2021 Vulnerable and Outdated Components"
    : "A05:2021 Security Misconfiguration";
  const matcher = (result["matcher-name"] ?? "").trim();

  return {
    fingerprint: fingerprintOf("nuclei", templateId, surface).toLowerCase(),
    title: `[Nuclei] ${name}`,
    category,
    cwe: cweOf(info),
    severity,
    surface,
    description:
      info.description?.trim() ||
      `Templat Nuclei "${templateId}" cocok pada target. Tinjau detail templat untuk memastikan dampaknya.`,
    impact: isCve
      ? "Target kemungkinan menjalankan komponen yang rentan terhadap CVE terkait."
      : "Konfigurasi/paparan yang cocok dengan templat Nuclei terdeteksi; verifikasi dampaknya sebelum menaikkan status.",
    evidence: `${surface} · template ${templateId}${matcher ? ` · matcher ${matcher}` : ""}`,
    remediation: info.remediation?.trim() || "Terapkan rekomendasi pada templat Nuclei terkait dan uji ulang.",
    reference: referenceOf(info),
    tags: ["nuclei", templateId, ...tags],
  };
}

function parseLines(stdout: string): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    let parsed: NucleiResult;
    try {
      parsed = JSON.parse(trimmed) as NucleiResult;
    } catch {
      continue;
    }
    const finding = mapResult(parsed);
    if (!finding) continue;
    if (seen.has(finding.fingerprint)) continue;
    seen.add(finding.fingerprint);
    findings.push(finding);
    if (findings.length >= 200) break;
  }
  return findings;
}

function baseArgs(target: string, config: ScannerConfig, jsonFlag: string): string[] {
  const args = [
    "-u",
    target,
    jsonFlag,
    "-silent",
    "-nc",
    "-disable-update-check",
    "-no-interactsh",
    "-severity",
    config.nucleiSeverities,
    "-etags",
    EXCLUDE_TAGS,
    "-rate-limit",
    "50",
    "-concurrency",
    "25",
    "-timeout",
    "10",
    "-retries",
    "1",
  ];
  if (config.nucleiTags) args.push("-tags", config.nucleiTags);
  // Use the templates bundled in the repo when present, so a fresh checkout
  // scans without a separate `nuclei -update-templates` step.
  const templates = bundledTemplatesDir();
  if (templates) args.push("-t", templates);
  return args;
}

export async function runNucleiChecks({
  target,
  config,
  log,
}: {
  target: string;
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const availability = nucleiAvailability(config.nucleiBin);
  if (!availability.ok) {
    log(`Nuclei dilewati: ${availability.reason}`);
    return [];
  }

  log(`Nuclei: menjalankan templat (severity=${config.nucleiSeverities}, batas ${config.nucleiTimeoutSec}s) ...`);

  let result = await runProcess(availability.bin, baseArgs(target, config, "-jsonl"), config.nucleiTimeoutSec * 1000);

  // Nuclei v2 does not understand -jsonl. Retry once with the legacy flag.
  if (result.code !== 0 && !result.stdout.trim() && /unknown flag|flag provided but not defined/i.test(result.stderr)) {
    log("Nuclei: flag -jsonl tidak dikenal, mencoba -json dengan versi lama.");
    result = await runProcess(availability.bin, baseArgs(target, config, "-json"), config.nucleiTimeoutSec * 1000);
  }

  if (result.code === 127) {
    log("Nuclei tidak tersedia: binary tidak dapat dijalankan (pastikan `nuclei` terpasang atau isi path absolut di konfigurasi).");
    return [];
  }
  if (result.timedOut) {
    log(`Nuclei melewati batas waktu ${config.nucleiTimeoutSec}s; sebagian hasil mungkin hilang.`);
  }

  const findings = parseLines(result.stdout);
  if (result.code !== 0 && findings.length === 0) {
    const detail = (result.stderr || result.stdout).replace(/\s+/g, " ").slice(0, 300);
    log(`Nuclei keluar dengan kode ${result.code} tanpa temuan: ${detail || "(tanpa keluaran)"}`);
    return [];
  }

  log(`Nuclei: ${findings.length} temuan dari templat.`);
  return findings;
}