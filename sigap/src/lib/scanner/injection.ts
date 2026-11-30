import "server-only";

import { safeGet } from "./ssrf";
import { fingerprintOf } from "./checks";
import type { ScannerConfig } from "./config";
import type { CrawlResult } from "./crawl";
import type { Finding, Severity } from "./types";

/**
 * Active injection testing (opt-in, double-gated).
 *
 * Safety model:
 *  - Only GET requests. No form is submitted, so nothing is created/updated/deleted.
 *  - Every request goes through `safeGet`, which re-validates each redirect hop
 *    with the SSRF guard.
 *  - Skipped parameter names that carry credentials or anti-CSRF tokens.
 *  - A hard request budget plus the configured inter-request delay.
 *  - A finding is only emitted when the evidence is unambiguous (DB error text,
 *    an unescaped reflected script tag, a local-file signature, our command
 *    marker, or cloud metadata / an internal service banner).
 */

const SENSITIVE_PARAM = /(pass(word|wd)?|pwd|secret|token|csrf|xsrf|authenticity|otp|captcha|session|auth|submit|_method|upload|file)$/i;

const SQL_ERROR =
  /(you have an error in your sql syntax|warning\s*:\s*mysql|unclosed quotation mark after the character string|quoted string not properly terminated|pg_query\(\)|postgresql.{0,40}error|ora-\d{5}|microsoft ole db provider for sql server|odbc sql server driver|sqlite.{0,30}error|sqlstate\[|syntax error at or near)/i;

type Target = { pageUrl: string; requestUrl: string; param: string; baseValue: string };

type Probe = {
  kind: "sqli" | "xss" | "lfi" | "cmdi" | "ssrf";
  payload: string;
  label: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function withParam(url: string, name: string, value: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set(name, value);
    return u.toString();
  } catch {
    return url;
  }
}

function endpointKey(url: string, param: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}|${param.toLowerCase()}`;
  } catch {
    return `${url}|${param.toLowerCase()}`;
  }
}

function token(): string {
  return Math.random().toString(36).slice(2, 10);
}

function buildTargets(crawl: CrawlResult): Target[] {
  const out: Target[] = [];
  const seen = new Set<string>();

  const push = (pageUrl: string, requestUrl: string, param: string, baseValue: string) => {
    if (!param || SENSITIVE_PARAM.test(param)) return;
    const key = endpointKey(requestUrl, param);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ pageUrl, requestUrl, param, baseValue });
  };

  for (const query of crawl.queries) {
    for (const param of query.params) {
      let base = "1";
      try {
        base = new URL(query.pageUrl).searchParams.get(param) ?? "1";
      } catch {
        /* keep default */
      }
      push(query.pageUrl, query.pageUrl, param, base);
    }
  }

  for (const form of crawl.forms) {
    if (form.method !== "GET" || form.hasPassword) continue;
    // Skip forms that clearly mutate or search external systems.
    if (/(delete|remove|hapus|create|update|edit|save|simpan|upload)/i.test(form.action)) continue;
    const injectable = form.inputs.filter((i) => i.type !== "hidden" && !SENSITIVE_PARAM.test(i.name));
    for (const input of injectable) {
      const url = new URL(form.action);
      for (const other of form.inputs) {
        if (other.name === input.name) continue;
        if (!url.searchParams.has(other.name)) url.searchParams.set(other.name, other.value || "1");
      }
      push(form.pageUrl, url.toString(), input.name, input.value || "1");
    }
  }

  return out;
}

function evidenceSnippet(body: string, matchIndex: number, radius = 120): string {
  const start = Math.max(0, matchIndex - radius);
  const end = Math.min(body.length, matchIndex + radius);
  return body.slice(start, end).replace(/\s+/g, " ").trim().slice(0, 300);
}

function makeFinding(args: {
  kind: Probe["kind"];
  target: Target;
  payload: string;
  status: number;
  evidence: string;
  severity: Severity;
  title: string;
  cwe: string;
  category: string;
  impact: string;
  remediation: string;
}): Finding {
  const { kind, target, payload, status, evidence, severity, title, cwe, category, impact, remediation } = args;
  return {
    fingerprint: fingerprintOf("injection", kind, endpointKey(target.requestUrl, target.param)).toLowerCase(),
    title: `${title} — parameter "${target.param}"`,
    category,
    cwe,
    severity,
    surface: target.requestUrl,
    description:
      `Scanner mengirim payload uji ke parameter "${target.param}" dan menemukan bukti yang dapat direproduksi. ` +
      `Payload: ${payload}`,
    impact,
    evidence: `HTTP ${status} · ${target.requestUrl}\n${evidence}`,
    remediation,
    tags: ["active-test", kind, "terkonfirmasi"],
  };
}

export async function runInjectionChecks({
  crawl,
  config,
  allowed,
  log,
  headers,
}: {
  target: string;
  crawl: CrawlResult | null;
  config: ScannerConfig;
  allowed: boolean;
  log: (msg: string) => void;
  /** Optional authenticated session headers. */
  headers?: Record<string, string>;
}): Promise<Finding[]> {
  if (!config.enableActiveTesting) {
    log("Uji injeksi aktif dimatikan oleh konfigurasi.");
    return [];
  }
  if (!allowed) {
    log("Uji injeksi aktif dilewati: aplikasi belum mencentang 'izinkan uji aktif'.");
    return [];
  }
  if (!crawl || crawl.pages.length === 0) {
    log("Uji injeksi aktif dilewati: crawler tidak menemukan permukaan (aktifkan crawler).");
    return [];
  }

  const targets = buildTargets(crawl);
  if (targets.length === 0) {
    log("Uji injeksi aktif: tidak ada parameter GET yang dapat diuji.");
    return [];
  }

  let budget = Math.max(0, config.activeMaxProbes);
  const findings: Finding[] = [];
  const baselineCache = new Map<string, { status: number; body: string; error: boolean }>();

  const request = async (url: string) => {
    if (budget <= 0) return null;
    budget--;
    await sleep(config.requestDelayMs);
    try {
      const res = await safeGet(url, { timeoutMs: 12_000, maxBytes: 512 * 1024, maxRedirects: 2, headers });
      return res;
    } catch {
      return null;
    }
  };

  const baselineFor = async (pageUrl: string) => {
    const cached = baselineCache.get(pageUrl);
    if (cached) return cached;
    const res = await request(pageUrl);
    const value = res
      ? { status: res.status, body: res.body, error: SQL_ERROR.test(res.body) }
      : { status: 0, body: "", error: false };
    baselineCache.set(pageUrl, value);
    return value;
  };

  log(`Uji injeksi aktif: ${targets.length} parameter GET akan diuji (anggaran ${config.activeMaxProbes} request).`);

  outer: for (const t of targets) {
    if (budget <= 0) break;
    const baseline = await baselineFor(t.pageUrl);
    const rand = token();

    const probes: Probe[] = [
      { kind: "sqli", payload: `${t.baseValue}'`, label: "quote" },
      { kind: "sqli", payload: `${t.baseValue}"`, label: "double-quote" },
      { kind: "xss", payload: `<script>linmas${rand}()</script>`, label: "script" },
      { kind: "lfi", payload: "../../../../../../etc/passwd", label: "etc-passwd" },
      { kind: "lfi", payload: "../../../../../../windows/win.ini", label: "win-ini" },
      { kind: "cmdi", payload: `${t.baseValue};echo LINMASCMD${rand}`, label: "echo-semicolon" },
      { kind: "cmdi", payload: `${t.baseValue}|echo LINMASCMD${rand}`, label: "echo-pipe" },
      { kind: "ssrf", payload: "http://169.254.169.254/latest/meta-data/", label: "aws-metadata" },
      { kind: "ssrf", payload: "http://127.0.0.1:22/", label: "local-ssh" },
    ];

    for (const probe of probes) {
      if (budget <= 0) break outer;
      const url = withParam(t.requestUrl, t.param, probe.payload);
      const res = await request(url);
      if (!res) continue;
      // Only judge 2xx/3xx responses that actually returned content.
      if (res.status >= 400 || !res.body) continue;

      if (probe.kind === "sqli") {
        if (SQL_ERROR.test(res.body) && !baseline.error) {
          const idx = res.body.search(SQL_ERROR);
          findings.push(
            makeFinding({
              kind: "sqli",
              target: t,
              payload: probe.payload,
              status: res.status,
              evidence: `Pesan error SQL muncul setelah payload kutip:\n${evidenceSnippet(res.body, idx)}`,
              severity: "HIGH",
              title: "Injeksi SQL berbasis error",
              cwe: "CWE-89",
              category: "A03:2021 Injection",
              impact:
                "Penyerang dapat memanipulasi kueri basis data, berpotensi membaca atau mengubah data sensitif. Pesan error membuktikan payload masuk ke kueri tanpa parameterisasi.",
              remediation:
                "Gunakan query berparameter/prepared statement, hindari menyusun SQL dari input, dan matikan pesan error rinci di produksi.",
            }),
          );
          break; // one confirmed SQLi per parameter is enough
        }
      } else if (probe.kind === "xss") {
        if (res.body.includes(probe.payload)) {
          findings.push(
            makeFinding({
              kind: "xss",
              target: t,
              payload: probe.payload,
              status: res.status,
              evidence: `Payload <script> dipantulkan tanpa di-encode pada respons.`,
              severity: "HIGH",
              title: "Reflected XSS",
              cwe: "CWE-79",
              category: "A03:2021 Injection",
              impact:
                "Penyerang dapat menyisipkan JavaScript yang dijalankan di browser korban (session theft, aksi atas nama korban).",
              remediation:
                "Encode output sesuai konteks, terapkan Content-Security-Policy, dan validasi/whitelist input.",
            }),
          );
          break;
        }
      } else if (probe.kind === "lfi") {
        const signature = probe.label === "etc-passwd" ? /root:[^:\n]*:0:0:/ : /\[extensions\]|for 16-bit app support/i;
        const match = signature.exec(res.body);
        if (match) {
          findings.push(
            makeFinding({
              kind: "lfi",
              target: t,
              payload: probe.payload,
              status: res.status,
              evidence: `Isi berkas lokal terpantul:\n${evidenceSnippet(res.body, match.index)}`,
              severity: "HIGH",
              title: "Path traversal / Local File Inclusion",
              cwe: "CWE-22",
              category: "A01:2021 Broken Access Control",
              impact: "Penyerang dapat membaca berkas di server (kredensial, konfigurasi, kode sumber).",
              remediation:
                "Jangan gunakan input langsung sebagai path. Gunakan allowlist nama berkas, normalkan path, dan batasi ke direktori yang diizinkan.",
            }),
          );
          break;
        }
      } else if (probe.kind === "cmdi") {
        const marker = `LINMASCMD${rand}`;
        if (res.body.includes(marker)) {
          findings.push(
            makeFinding({
              kind: "cmdi",
              target: t,
              payload: probe.payload,
              status: res.status,
              evidence: `Marker perintah (${marker}) muncul pada respons — perintah shell dieksekusi.`,
              severity: "CRITICAL",
              title: "Command injection",
              cwe: "CWE-78",
              category: "A03:2021 Injection",
              impact: "Eksekusi perintah sistem operasi sebagai pengguna server — kompromi penuh host.",
              remediation:
                "Hindari shell; gunakan API tanpa shell dengan argumen terpisah, validasi allowlist, dan jalankan dengan hak minimum.",
            }),
          );
          break;
        }
      } else if (probe.kind === "ssrf") {
        const metadata = /(ami-id|instance-id|iam\/security-credentials|placement\/availability-zone)/i.exec(res.body);
        const sshBanner = /SSH-2\.0-[A-Za-z0-9._-]+/i.exec(res.body);
        const hit = metadata ?? sshBanner;
        if (hit) {
          findings.push(
            makeFinding({
              kind: "ssrf",
              target: t,
              payload: probe.payload,
              status: res.status,
              evidence: `Respons memuat konten dari tujuan internal:\n${evidenceSnippet(res.body, hit.index)}`,
              severity: "HIGH",
              title: "Server-Side Request Forgery (SSRF)",
              cwe: "CWE-918",
              category: "A10:2021 Server-Side Request Forgery (SSRF)",
              impact:
                "Server target dapat dipaksa mengakses layanan internal / metadata cloud, berpotensi mencuri kredensial instans.",
              remediation:
                "Validasi tujuan dengan allowlist, blokir alamat privat/link-local, dan matikan akses metadata dari aplikasi.",
            }),
          );
          break;
        }
      }
    }
  }

  log(`Uji injeksi aktif: ${findings.length} temuan terkonfirmasi (sisa anggaran ${budget}).`);
  return findings;
}