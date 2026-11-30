import "server-only";

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fingerprintOf } from "./checks";
import type { Finding } from "./types";

const CLASS_META: Record<string, { label: string; category: string; cwe?: string; note: string }> = {
  idor: {
    label: "IDOR / Broken Object Level Authorization",
    category: "A01:2021 Broken Access Control",
    cwe: "CWE-639",
    note: "Endpoint dengan parameter objek berpotensi tidak memverifikasi kepemilikan.",
  },
  auth: { label: "Authentication bypass", category: "A07:2021 Identification and Authentication Failures", cwe: "CWE-287", note: "Endpoint autentikasi perlu diuji ulang." },
  xss: { label: "Cross-Site Scripting", category: "A03:2021 Injection", cwe: "CWE-79", note: "Parameter direfleksikan/ditampilkan; uji eksekusi skrip." },
  sqli: { label: "SQL Injection", category: "A03:2021 Injection", cwe: "CWE-89", note: "Parameter berpotensi masuk ke query tanpa parameterisasi." },
  ssti: { label: "Server-Side Template Injection", category: "A03:2021 Injection", cwe: "CWE-1336", note: "Input berpotensi dirender sebagai template." },
  lfi: { label: "Path Traversal / LFI", category: "A01:2021 Broken Access Control", cwe: "CWE-22", note: "Parameter berkas berpotensi membaca jalur di luar direktori." },
  ssrf: { label: "Server-Side Request Forgery", category: "A10:2021 Server-Side Request Forgery (SSRF)", cwe: "CWE-918", note: "Parameter URL berpotensi dipakai server untuk request internal." },
  "open-redirect": { label: "Open Redirect", category: "A01:2021 Broken Access Control", cwe: "CWE-601", note: "Parameter redirect berpotensi mengarahkan ke domain luar." },
  csrf: { label: "Cross-Site Request Forgery", category: "A01:2021 Broken Access Control", cwe: "CWE-352", note: "Aksi state-changing perlu diverifikasi token/Origin." },
  jwt: { label: "JWT / token trust", category: "A07:2021 Identification and Authentication Failures", cwe: "CWE-347", note: "Token perlu diuji validasi tanda tangan/klaim." },
  graphql: { label: "GraphQL authorization", category: "A01:2021 Broken Access Control", cwe: "CWE-639", note: "Resolver GraphQL perlu diuji otorisasi per-field." },
  "api-misconfig": { label: "API misconfiguration", category: "A05:2021 Security Misconfiguration", cwe: "CWE-16", note: "Endpoint API perlu diperiksa konfigurasi & autentikasinya." },
  "business-logic": { label: "Business logic", category: "A04:2021 Insecure Design", cwe: "CWE-840", note: "Alur bisnis perlu diuji untuk penyalahgunaan." },
  "race-condition": { label: "Race condition", category: "A04:2021 Insecure Design", cwe: "CWE-362", note: "Operasi paralel perlu diuji untuk TOCTOU." },
  "cache-poison": { label: "Cache poisoning", category: "A05:2021 Security Misconfiguration", cwe: "CWE-349", note: "Mekanisme cache perlu diuji konsistensi key." },
  cors: { label: "CORS misconfiguration", category: "A05:2021 Security Misconfiguration", cwe: "CWE-942", note: "Kebijakan CORS perlu diverifikasi." },
  "host-header": { label: "Host header injection", category: "A05:2021 Security Misconfiguration", cwe: "CWE-644", note: "Nilai Host/X-Forwarded-Host perlu diuji." },
  "file-upload": { label: "Unrestricted file upload", category: "A05:2021 Security Misconfiguration", cwe: "CWE-434", note: "Endpoint unggah berkas perlu diuji validasi tipe/eksekusi." },
  xxe: { label: "XML External Entity", category: "A05:2021 Security Misconfiguration", cwe: "CWE-611", note: "Parser XML perlu diuji entitas eksternal." },
};

type CbhItem = {
  url?: string;
  param?: string;
  method?: string;
  vuln_class?: string;
  source?: string;
  note?: string;
  evidence?: string;
};

export type { CbhItem };

export type CbhReconResult = {
  findings: Finding[];
  items: CbhItem[];
  outOfScope: string[];
};

export function cbhRepoPath(): string {
  return process.env.CBH_REPO || path.resolve(process.cwd(), "..");
}

export function cbhAvailability(): { ok: boolean; reason?: string; python: string; bridge: string } {
  const python = process.env.CBH_PYTHON || "python";
  const bridge = path.join(process.cwd(), "scripts", "cbh-bridge.py");
  const repo = cbhRepoPath();
  if (!existsSync(path.join(repo, "engine", "recon.py"))) {
    return { ok: false, reason: `engine/recon.py tidak ditemukan di ${repo}`, python, bridge };
  }
  if (!existsSync(bridge)) {
    return { ok: false, reason: `bridge tidak ditemukan di ${bridge}`, python, bridge };
  }
  return { ok: true, python, bridge };
}

function runProcess(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const child = spawn(cmd, args, {
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve({ code: 124, stdout, stderr: `${stderr}\n(timeout ${timeoutMs}ms)` });
      }
    }, timeoutMs);
    child.stdout?.on("data", (d) => {
      stdout += String(d);
      if (stdout.length > 2_000_000) stdout = stdout.slice(-2_000_000);
    });
    child.stderr?.on("data", (d) => {
      stderr += String(d);
      if (stderr.length > 500_000) stderr = stderr.slice(-500_000);
    });
    child.on("error", (e) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: 127, stdout, stderr: `${stderr}\n${e.message}` });
      }
    });
    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: code ?? 1, stdout, stderr });
      }
    });
  });
}

/**
 * Run Claude-BugHunter's deterministic SPA recon and map the discovered attack
 * surface to candidate findings (severity INFO, tagged "kandidat"). These are
 * leads for a human auditor, not confirmed vulnerabilities.
 */
export async function runCbhRecon(target: string, log: (msg: string) => void): Promise<CbhReconResult> {
  const empty: CbhReconResult = { findings: [], items: [], outOfScope: [] };
  const avail = cbhAvailability();
  if (!avail.ok) {
    log(`Adapter Claude-BugHunter tidak aktif: ${avail.reason}`);
    return empty;
  }

  const outFile = path.join(os.tmpdir(), `linmas-cbh-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
  log("Menjalankan recon Claude-BugHunter (engine/recon.py) ...");

  let result: { code: number; stdout: string; stderr: string };
  try {
    result = await runProcess(avail.python, [avail.bridge, target, outFile], 120_000);
  } catch (e) {
    log(`Adapter gagal dijalankan: ${(e as Error).message}`);
    return empty;
  }

  let raw: string | null = null;
  try {
    raw = await fs.readFile(outFile, "utf8");
  } catch {
    raw = null;
  } finally {
    await fs.unlink(outFile).catch(() => {});
  }

  if (result.code !== 0 && !raw) {
    log(`Recon gagal (exit ${result.code}): ${(result.stderr || result.stdout).slice(0, 400).replace(/\s+/g, " ")}`);
    return empty;
  }

  let data: { items?: CbhItem[]; out_of_scope?: string[]; error?: string };
  try {
    data = JSON.parse(raw ?? result.stdout.slice(result.stdout.lastIndexOf("{")));
  } catch {
    log("Keluaran recon bukan JSON yang valid — adapter dilewati.");
    return empty;
  }
  if (data.error) {
    log(`Recon melaporkan error: ${data.error}`);
    return empty;
  }

  const outOfScope = data.out_of_scope ?? [];
  // Secret matches are handled (with redaction + full 48-pattern catalog) by the
  // dedicated secrets module. Dropping them here avoids a duplicate, vague
  // "kandidat info-leak" row that hides the actual evidence.
  const items = (data.items ?? []).filter((i) => i && i.url && i.source !== "secret");
  log(`Recon menemukan ${items.length} unit permukaan serangan.`);
  if (outOfScope.length) log(`Host di luar scope (tidak diuji): ${outOfScope.slice(0, 8).join(", ")}`);

  // Group candidates by vulnerability class so each class yields one actionable row.
  const groups = new Map<string, CbhItem[]>();
  for (const item of items) {
    const cls = (item.vuln_class || "unknown").toLowerCase();
    if (cls === "unknown") continue;
    const list = groups.get(cls) ?? [];
    list.push(item);
    groups.set(cls, list);
  }

  const findings: Finding[] = [];
  for (const [cls, list] of groups) {
    const meta = CLASS_META[cls] ?? {
      label: cls,
      category: "A04:2021 Insecure Design",
      note: "Permukaan serangan teridentifikasi; verifikasi manual diperlukan.",
    };
    const surfaces = [...new Set(list.map((i) => (i.param ? `${i.url} (${i.param})` : i.url!)))].slice(0, 25);
    findings.push({
      fingerprint: fingerprintOf("cbh-surface", cls),
      title: `Kandidat ${meta.label} teridentifikasi pada permukaan aplikasi`,
      category: meta.category,
      cwe: meta.cwe,
      severity: "INFO",
      surface: surfaces[0],
      description:
        `${meta.note} Ditemukan oleh pemetaan permukaan Claude-BugHunter (recon deterministik), ` +
        `belum dikonfirmasi sebagai kerentanan. Auditor perlu memverifikasi setiap endpoint.`,
      impact: "Kandidat ini mempersempit area uji dan berpotensi menjadi temuan nyata setelah diverifikasi.",
      evidence: `${list.length} endpoint terkait:\n${surfaces.join("\n")}`,
      remediation: "Lakukan uji manual terarah pada endpoint kandidat, konfirmasi dampak, lalu ubah status temuan ini.",
      reference: "https://github.com/elementalsouls/Claude-BugHunter",
      tags: ["claude-bughunter", "surface", cls, "kandidat"],
    });
  }

  if (findings.length === 0 && items.length > 0) {
    findings.push({
      fingerprint: fingerprintOf("cbh-surface", "map"),
      title: "Permukaan serangan berhasil dipetakan (Claude-BugHunter)",
      category: "A05:2021 Security Misconfiguration",
      severity: "INFO",
      surface: target,
      description: "Recon menemukan endpoint tetapi tidak memetakannya ke kelas kerentanan tertentu.",
      evidence: `${items.length} endpoint ditemukan.`,
      remediation: "Tinjau daftar endpoint untuk pengujian manual.",
      reference: "https://github.com/elementalsouls/Claude-BugHunter",
      tags: ["claude-bughunter", "surface", "kandidat"],
    });
  }

  log(`Adapter Claude-BugHunter menyumbang ${findings.length} baris kandidat.`);
  return { findings, items, outOfScope };
}