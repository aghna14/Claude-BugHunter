import "server-only";

import crypto from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import { safeGet, type SafeResponse } from "./ssrf";
import type { Finding, ScanProfile, Severity } from "./types";

const SEV_RANK: Record<Severity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };
function worst(a: Severity, b: Severity): Severity {
  return SEV_RANK[a] <= SEV_RANK[b] ? a : b;
}

export function fingerprintOf(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 32);
}

/**
 * Append a path segment to a target URL without losing its query string.
 * String concatenation broke when the target already had `?param=value`
 * (the segment landed inside the last query value). Keeping the pathname and
 * search intact makes probing a URL such as `?next=/dashboard` behave sanely.
 */
export function appendPath(base: string, segment: string): string {
  try {
    const url = new URL(base);
    url.pathname = `${url.pathname.replace(/\/+$/, "")}${segment.startsWith("/") ? segment : `/${segment}`}`;
    return url.toString();
  } catch {
    return `${base.replace(/\/+$/, "")}${segment.startsWith("/") ? segment : `/${segment}`}`;
  }
}

export type CheckContext = {
  target: string;
  profile: ScanProfile;
  appEnv: string;
  log: (msg: string) => void;
};

type SensitiveProbe = {
  path: string;
  title: string;
  severity: Severity;
  category: string;
  cwe?: string;
  remediation: string;
  reference?: string;
  signature?: RegExp;
  binary?: boolean;
};

const SENSITIVE_PATHS: SensitiveProbe[] = [
  {
    path: "/.env",
    title: "Berkas konfigurasi .env terekspos publik",
    severity: "HIGH",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-538",
    remediation: "Hapus/pindahkan berkas .env dari direktori web publik, putar ulang seluruh kredensial yang bocor, dan blokir akses dotfile di server web.",
    reference: "https://owasp.org/www-project-top-ten/",
    signature: /(^|\n)[A-Z0-9_]{3,}=.+/,
  },
  {
    path: "/.git/config",
    title: "Repositori Git terekspos (.git/config)",
    severity: "HIGH",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-527",
    remediation: "Larang akses ke direktori .git di server web; jangan pernah deploy folder .git ke produksi.",
    signature: /\[core\]/,
  },
  {
    path: "/.git/HEAD",
    title: "Metadata Git terekspos (.git/HEAD)",
    severity: "HIGH",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-527",
    remediation: "Blokir akses ke direktori .git. Bila terekspos, seluruh riwayat sumber dapat diunduh penyerang.",
    signature: /^ref:\s/,
  },
  {
    path: "/package.json",
    title: "Manifest dependensi terekspos (/package.json)",
    severity: "LOW",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-200",
    remediation: "Sajikan berkas statis hanya dari folder build; blokir akses ke manifest sumber di produksi.",
    signature: /"name"\s*:\s*"/,
  },
  {
    path: "/composer.json",
    title: "Manifest dependensi terekspos (/composer.json)",
    severity: "LOW",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-200",
    remediation: "Blokir akses ke manifest dependensi di produksi.",
    signature: /"require"\s*:|"name"\s*:\s*"/,
  },
  {
    path: "/backup.zip",
    title: "Berkas cadangan terekspos (/backup.zip)",
    severity: "HIGH",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-530",
    remediation: "Pindahkan cadangan ke lokasi non-publik dan lindungi dengan autentikasi.",
  },
  {
    path: "/db.sql",
    title: "Dump basis data terekspos (/db.sql)",
    severity: "HIGH",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-530",
    remediation: "Hapus dump basis data dari web root dan batasi akses.",
  },
  {
    path: "/.DS_Store",
    title: "Indeks direktori macOS terekspos (/.DS_Store)",
    severity: "LOW",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-548",
    remediation: "Blokir dotfile pada server web.",
    binary: true,
    signature: /Bud1/,
  },
  {
    path: "/server-status",
    title: "Halaman status server terekspos (/server-status)",
    severity: "MEDIUM",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-200",
    remediation: "Batasi /server-status hanya untuk localhost (require local) atau nonaktifkan.",
    signature: /Apache Server Status/,
  },
  {
    path: "/swagger.json",
    title: "Spesifikasi API terekspos (/swagger.json)",
    severity: "LOW",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-200",
    remediation: "Batasi dokumentasi API dari publik atau lindungi dengan autentikasi.",
    signature: /"swagger"|"openapi"/,
  },
  {
    path: "/openapi.json",
    title: "Spesifikasi API terekspos (/openapi.json)",
    severity: "LOW",
    category: "A05:2021 Security Misconfiguration",
    cwe: "CWE-200",
    remediation: "Batasi dokumentasi API dari publik atau lindungi dengan autentikasi.",
    signature: /"swagger"|"openapi"/,
  },
];

function headerFinding(partial: Omit<Finding, "fingerprint"> & { key: string }): Finding {
  const { key, ...rest } = partial;
  return { ...rest, fingerprint: fingerprintOf("hdrinfo", key) };
}

function analyseHeaders(res: SafeResponse): Finding[] {
  const out: Finding[] = [];
  const h = res.headers;
  const isHtml = (h["content-type"] ?? "").includes("html");
  if (!isHtml) return out;

  if (!h["content-security-policy"]) {
    out.push(
      headerFinding({
        key: "csp",
        title: "Kebijakan Content-Security-Policy (CSP) belum diterapkan",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-693",
        severity: "LOW",
        surface: res.finalUrl,
        description: "Respons HTML tidak menyertakan header Content-Security-Policy sehingga browser tidak membatasi sumber skrip/gaya.",
        impact: "Mempermudah eksploitasi XSS karena tidak ada pertahanan berlapis di sisi browser.",
        evidence: "Header Content-Security-Policy tidak ada pada respons.",
        remediation: "Terapkan CSP bertahap (mulai report-only) dengan default-src 'self' dan hindari 'unsafe-inline'.",
        reference: "https://owasp.org/www-community/controls/Content_Security_Policy",
        tags: ["headers", "misconfiguration"],
      }),
    );
  }

  const hasFrameAncestors = /frame-ancestors/i.test(h["content-security-policy"] ?? "");
  if (!h["x-frame-options"] && !hasFrameAncestors) {
    out.push(
      headerFinding({
        key: "xfo",
        title: "Perlindungan clickjacking belum aktif",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-1021",
        severity: "LOW",
        surface: res.finalUrl,
        description: "Tidak ada X-Frame-Options maupun frame-ancestors pada CSP, sehingga halaman dapat dibingkai situs lain.",
        impact: "Penyerang dapat menyusun serangan clickjacking terhadap aksi sensitif pengguna.",
        evidence: "Header X-Frame-Options dan CSP frame-ancestors tidak ditemukan.",
        remediation: "Set X-Frame-Options: DENY atau CSP frame-ancestors 'none'.",
        reference: "https://owasp.org/www-community/attacks/Clickjacking",
        tags: ["headers", "clickjacking"],
      }),
    );
  }

  if ((h["x-content-type-options"] ?? "").toLowerCase() !== "nosniff") {
    out.push(
      headerFinding({
        key: "nosniff",
        title: "Header X-Content-Type-Options tidak diset",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-693",
        severity: "LOW",
        surface: res.finalUrl,
        description: "Tanpa X-Content-Type-Options: nosniff, browser dapat menebak MIME type dan mengeksekusi berkas yang tidak semestinya.",
        impact: "Berpotensi memperluas dampak serangan XSS berbasis berkas yang diunggah.",
        evidence: `Nilai header: ${h["x-content-type-options"] ?? "(tidak ada)"}`,
        remediation: "Set X-Content-Type-Options: nosniff pada semua respons.",
        tags: ["headers", "misconfiguration"],
      }),
    );
  }

  const missingInfo: string[] = [];
  if (!h["referrer-policy"]) missingInfo.push("Referrer-Policy");
  if (!h["permissions-policy"]) missingInfo.push("Permissions-Policy");
  if (res.finalUrl.startsWith("https://") && !h["strict-transport-security"]) missingInfo.push("Strict-Transport-Security (HSTS)");
  if (missingInfo.length) {
    out.push(
      headerFinding({
        key: "info-headers",
        title: "Header keamanan pelengkap belum lengkap",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-693",
        severity: "INFO",
        surface: res.finalUrl,
        description: "Beberapa header pengerasan (hardening) belum diset pada respons.",
        impact: "Meningkatkan permukaan serangan: kebocoran referer, akses fitur browser, dan downgrade HTTPS.",
        evidence: `Belum diset: ${missingInfo.join(", ")}`,
        remediation: "Set Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy sesuai kebutuhan, dan HSTS (max-age=31536000; includeSubDomains) setelah HTTPS stabil.",
        tags: ["headers", "hardening"],
      }),
    );
  }
  return out;
}

function analyseBanner(res: SafeResponse): Finding[] {
  const out: Finding[] = [];
  const powered = res.headers["x-powered-by"];
  const server = res.headers["server"];
  if (powered || server) {
    const parts = [powered ? `X-Powered-By: ${powered}` : null, server ? `Server: ${server}` : null].filter(Boolean);
    out.push(
      headerFinding({
        key: "banner",
        title: "Informasi teknologi terungkap lewat header",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-200",
        severity: "INFO",
        surface: res.finalUrl,
        description: "Header respons mengungkap teknologi/versi yang digunakan.",
        impact: "Mempermudah penyerang memilih eksploitasi yang sesuai (fingerprinting).",
        evidence: parts.join(" · "),
        remediation: "Matikan X-Powered-By (mis. poweredByHeader: false pada Next.js) dan batasi detail header Server.",
        tags: ["banner", "fingerprint"],
      }),
    );
  }
  return out;
}

function analyseCookies(res: SafeResponse): Finding[] {
  const out: Finding[] = [];
  const raw = res.headers["set-cookie"];
  if (!raw) return out;
  const isHttps = res.finalUrl.startsWith("https://");
  // Split on commas that precede a new cookie name (rough but adequate for attribute parsing).
  const cookies = raw.split(/,(?=\s*[A-Za-z0-9_-]+=)/);
  const seen = new Set<string>();
  for (const cookie of cookies) {
    const name = cookie.split("=")[0]?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const lower = cookie.toLowerCase();
    const issues: { text: string; severity: Severity }[] = [];
    if (!lower.includes("httponly")) issues.push({ text: "tanpa HttpOnly", severity: "MEDIUM" });
    if (isHttps && !lower.includes("secure")) issues.push({ text: "tanpa Secure", severity: "LOW" });
    if (!lower.includes("samesite")) issues.push({ text: "tanpa SameSite", severity: "LOW" });
    if (!issues.length) continue;
    const severity = issues.map((i) => i.severity).reduce((a, b) => worst(a, b));
    out.push({
      fingerprint: fingerprintOf("cookie", name),
      title: `Atribut cookie "${name}" belum aman`,
      category: "A05:2021 Security Misconfiguration",
      cwe: "CWE-614",
      severity,
      surface: res.finalUrl,
      description: "Cookie sesi/identitas tidak dilindungi atribut keamanan yang memadai.",
      impact: "Cookie berpotensi dicuri lewat XSS atau terkirim melalui koneksi tidak terenkripsi.",
      evidence: `Cookie "${name}": ${issues.map((i) => i.text).join(", ")}`,
      remediation: "Set HttpOnly, Secure, dan SameSite=Lax/Strict pada cookie sensitif.",
      tags: ["cookie", "session"],
    });
  }
  return out;
}

function fetchErrorDetail(e: unknown): string {
  const err = e as { cause?: { code?: string; message?: string }; code?: string; message?: string };
  // Dual-stack connect failures surface as an AggregateError one level down.
  const agg = err?.cause as unknown as { errors?: Array<{ code?: string; message?: string }> };
  const nested = agg?.errors?.[0];
  const code = err?.cause?.code ?? nested?.code ?? err?.code;
  const causeMessage = err?.cause?.message ?? nested?.message;
  const base = err?.message || "fetch failed";
  const parts = [base];
  if (code) parts.push(code);
  if (causeMessage && causeMessage !== base) parts.push(causeMessage);
  return parts.join(" · ");
}

/**
 * Turn a failed HTTPS handshake into a human-readable reason. Node's fetch only
 * exposes "fetch failed" and hides the real cause under `error.cause`, which made
 * an expired certificate look like an unreachable host.
 */
function tlsErrorReason(e: unknown): string | null {
  const err = e as { cause?: { code?: string; message?: string }; code?: string; message?: string };
  const code = err?.cause?.code ?? err?.code ?? "";
  const text = `${err?.cause?.message ?? ""} ${err?.message ?? ""}`;
  if (code === "CERT_HAS_EXPIRED" || /certificate has expired/i.test(text)) {
    return "Sertifikat TLS target sudah kedaluwarsa (CERT_HAS_EXPIRED).";
  }
  if (code === "CERT_NOT_YET_VALID" || /not yet valid/i.test(text)) {
    return "Sertifikat TLS belum berlaku (CERT_NOT_YET_VALID).";
  }
  if (code === "DEPTH_ZERO_SELF_SIGNED_CERT" || /self[- ]signed certificate/i.test(text)) {
    return "Sertifikat TLS bersifat self-signed sehingga tidak dipercaya.";
  }
  if (code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || /unable to verify the first certificate/i.test(text)) {
    return "Rantai sertifikat TLS tidak dapat diverifikasi (UNABLE_TO_VERIFY_LEAF_SIGNATURE).";
  }
  if (code === "ERR_TLS_CERT_ALTNAME_INVALID" || /altnames/i.test(text)) {
    return "Nama host tidak cocok dengan nama pada sertifikat TLS (hostname mismatch).";
  }
  if (typeof code === "string" && code.startsWith("CERT_")) {
    return `Sertifikat TLS tidak valid (${code}).`;
  }
  return null;
}

async function analyseTls(target: string, log: (m: string) => void): Promise<Finding[]> {
  const url = new URL(target);
  if (url.protocol !== "https:") return [];
  const host = url.hostname;
  const port = url.port ? Number(url.port) : 443;
  return new Promise((resolve) => {
    let done = false;
    const finish = (f: Finding[]) => {
      if (!done) {
        done = true;
        resolve(f);
      }
    };
    try {
      const socket = tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, timeout: 8000 }, () => {
        const cert = socket.getPeerCertificate();
        socket.end();
        if (!cert || !cert.valid_to) return finish([]);
        const days = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86400000);
        if (days < 0) {
          finish([
            {
              fingerprint: fingerprintOf("tls", "expired"),
              title: "Sertifikat TLS sudah kedaluwarsa",
              category: "A02:2021 Cryptographic Failures",
              cwe: "CWE-295",
              severity: "MEDIUM",
              surface: `${host}:${port}`,
              evidence: `valid_to: ${cert.valid_to}`,
              remediation: "Perbarui sertifikat TLS dan pasang pemantauan kedaluwarsa otomatis.",
              tags: ["tls"],
            },
          ]);
        } else if (days <= 21) {
          finish([
            {
              fingerprint: fingerprintOf("tls", "expiring"),
              title: "Sertifikat TLS mendekati kedaluwarsa",
              category: "A02:2021 Cryptographic Failures",
              cwe: "CWE-295",
              severity: "INFO",
              surface: `${host}:${port}`,
              evidence: `Berlaku ${days} hari lagi (valid_to: ${cert.valid_to})`,
              remediation: "Jadwalkan pembaruan sertifikat (mis. ACME/Let's Encrypt) sebelum kedaluwarsa.",
              tags: ["tls"],
            },
          ]);
        } else {
          finish([]);
        }
      });
      socket.on("error", () => finish([]));
      socket.on("timeout", () => {
        socket.destroy();
        finish([]);
      });
    } catch (e) {
      log(`TLS check dilewati: ${(e as Error).message}`);
      finish([]);
    }
  });
}

async function analyseSensitiveFiles(ctx: CheckContext): Promise<Finding[]> {
  const out: Finding[] = [];
  const baseline = await safeGet(appendPath(ctx.target, `/__linmas_probe_${Date.now()}`), { timeoutMs: 8000, maxBytes: 4096 });
  const spaCatchAll = baseline.status === 200 && (baseline.headers["content-type"] ?? "").includes("html");
  if (spaCatchAll) ctx.log("Target mengembalikan 200 untuk semua path (SPA catch-all) — verifikasi berkas sensitif memakai signature konten.");

  for (const probe of SENSITIVE_PATHS) {
    try {
      const res = await safeGet(appendPath(ctx.target, probe.path), { timeoutMs: 8000, maxBytes: 128 * 1024 });
      if (res.status !== 200) continue;
      const ctype = res.headers["content-type"] ?? "";
      const isHtml = ctype.includes("html");
      const signatureHit = probe.signature ? probe.signature.test(res.body) : false;
      // Only report if the response is distinctively the sensitive file (signature)
      // or it is not the SPA shell that returns HTML for everything.
      const report = signatureHit || (!spaCatchAll && !isHtml);
      if (!report) continue;
      out.push({
        fingerprint: fingerprintOf("path", probe.path),
        title: probe.title,
        category: probe.category,
        cwe: probe.cwe,
        severity: probe.severity,
        surface: res.finalUrl,
        description: `Permintaan ${probe.path} mengembalikan HTTP 200 dengan konten yang tampak seperti berkas sensitif.`,
        impact: "Penyerang dapat memperoleh kredensial/data internal tanpa autentikasi.",
        evidence: `HTTP 200 · content-type: ${ctype || "-"} · ${res.body.slice(0, 160).replace(/\s+/g, " ")}`,
        remediation: probe.remediation,
        reference: probe.reference,
        tags: ["exposure", "misconfiguration"],
      });
    } catch {
      /* unreachable path — ignore */
    }
  }
  return out;
}

async function analyseCors(ctx: CheckContext): Promise<Finding[]> {
  const evil = "https://linmas-cors-probe.example";
  try {
    const res = await safeGet(ctx.target, { timeoutMs: 10000, headers: { origin: evil } });
    const acao = res.headers["access-control-allow-origin"];
    const acac = (res.headers["access-control-allow-credentials"] ?? "").toLowerCase() === "true";
    if (!acao) return [];
    if (acao === evil && acac) {
      return [
        {
          fingerprint: fingerprintOf("cors", "reflect-cred"),
          title: "CORS memantulkan Origin sembarang dengan kredensial",
          category: "A05:2021 Security Misconfiguration",
          cwe: "CWE-942",
          severity: "HIGH",
          surface: res.finalUrl,
          description: "Server memantulkan Origin penyerang dan mengizinkan kredensial pada permintaan lintas-origin.",
          impact: "Situs penyerang dapat membaca respons terautentikasi milik korban.",
          evidence: `Access-Control-Allow-Origin: ${acao}; Access-Control-Allow-Credentials: true`,
          remediation: "Gunakan allowlist origin eksplisit; jangan pantulkan Origin sembarang bersama credentials.",
          reference: "https://portswigger.net/web-security/cors",
          tags: ["cors"],
        },
      ];
    }
    if (acao === "*") {
      return [
        {
          fingerprint: fingerprintOf("cors", "wildcard"),
          title: "CORS mengizinkan origin wildcard (*)",
          category: "A05:2021 Security Misconfiguration",
          cwe: "CWE-942",
          severity: "LOW",
          surface: res.finalUrl,
          description: "Access-Control-Allow-Origin bernilai * sehingga sumber daya dapat dibaca lintas-origin.",
          impact: "Bila endpoint berisi data sensitif tanpa autentikasi, data dapat dibaca lintas-origin.",
          evidence: "Access-Control-Allow-Origin: *",
          remediation: "Batasi CORS ke daftar origin tepercaya; hindari wildcard pada endpoint berdata sensitif.",
          tags: ["cors"],
        },
      ];
    }
  } catch {
    /* ignore */
  }
  return [];
}

async function analyseErrorLeakage(ctx: CheckContext): Promise<Finding[]> {
  const payloads = ["'", '"', "%27", "{{7*7}}"];
  const signatures: { re: RegExp; label: string }[] = [
    { re: /PrismaClientKnownRequestError|PrismaClientValidationError/, label: "stack trace Prisma" },
    { re: /SQL syntax.*MySQL|You have an error in your SQL syntax/i, label: "error SQL" },
    { re: /Traceback \(most recent call last\)/, label: "traceback Python" },
    { re: /at Object\.<anonymous>|\/node_modules\//, label: "stack trace Node.js" },
    { re: /Exception in thread|java\.lang\.[A-Z]/, label: "stack trace Java" },
    { re: /Warning: mysqli?_|Uncaught (Error|Exception)/i, label: "error PHP" },
  ];
  for (const p of payloads) {
    try {
      const res = await safeGet(`${ctx.target}${ctx.target.includes("?") ? "&" : "?"}linmas_probe=${encodeURIComponent(p)}`, {
        timeoutMs: 10000,
        maxBytes: 256 * 1024,
      });
      // Inject into path too (some frameworks reflect path errors).
      const pathRes = res.status >= 400 ? await safeGet(appendPath(ctx.target, `/${encodeURIComponent(p)}`), { timeoutMs: 10000, maxBytes: 256 * 1024 }) : null;
      for (const body of [res.body, pathRes?.body ?? ""]) {
        for (const sig of signatures) {
          if (sig.re.test(body)) {
            return [
              {
                fingerprint: fingerprintOf("error-leak", sig.label),
                title: "Pesan error verbose membocorkan detail internal",
                category: "A05:2021 Security Misconfiguration",
                cwe: "CWE-209",
                severity: "MEDIUM",
                surface: res.finalUrl,
                description: `Input tidak wajar (${p}) memicu ${sig.label} yang tampil ke klien.`,
                impact: "Detail internal (struktur kode, versi, jalur berkas) membantu penyerang menyusun serangan lanjutan.",
                evidence: body.slice(0, 200).replace(/\s+/g, " "),
                remediation: "Aktifkan mode produksi (tanpa stack trace), tangani error secara generik, dan log detail hanya di server.",
                reference: "https://owasp.org/www-community/Improper_Error_Handling",
                tags: ["error-handling", "information-disclosure"],
              },
            ];
          }
        }
      }
    } catch {
      /* ignore */
    }
  }
  return [];
}

async function analyseMethods(ctx: CheckContext): Promise<Finding[]> {
  try {
    const res = await safeGet(ctx.target, { method: "OPTIONS", timeoutMs: 8000, maxBytes: 8192 });
    const allow = (res.headers["allow"] ?? "").toUpperCase();
    const risky = ["TRACE", "PUT", "DELETE", "PATCH"].filter((m) => allow.includes(m));
    if (risky.length) {
      return [
        {
          fingerprint: fingerprintOf("methods", risky.join(",")),
          title: "Metode HTTP berisiko diaktifkan",
          category: "A05:2021 Security Misconfiguration",
          cwe: "CWE-749",
          severity: "LOW",
          surface: res.finalUrl,
          description: "Respons OPTIONS mengiklankan metode HTTP yang berpotensi berbahaya.",
          impact: "Metode seperti TRACE/PUT/DELETE dapat dipakai untuk eksploitasi bila tidak dibutuhkan.",
          evidence: `Allow: ${res.headers["allow"] ?? "(kosong)"}`,
          remediation: "Nonaktifkan metode HTTP yang tidak diperlukan di server web.",
          tags: ["methods", "misconfiguration"],
        },
      ];
    }
  } catch {
    /* ignore */
  }
  return [];
}

function analysePlainHttp(ctx: CheckContext): Finding[] {
  if (!ctx.target.startsWith("http://")) return [];
  const prod = ctx.appEnv === "PRODUCTION";
  return [
    {
      fingerprint: fingerprintOf("http", "no-tls"),
      title: "Aplikasi diakses tanpa HTTPS",
      category: "A02:2021 Cryptographic Failures",
      cwe: "CWE-319",
      severity: prod ? "MEDIUM" : "LOW",
      surface: ctx.target,
      description: "Target hanya tersedia melalui HTTP sehingga lalu lintas tidak terenkripsi.",
      impact: "Kredensial dan data sesi dapat disadap atau dimodifikasi (man-in-the-middle).",
      evidence: `Target: ${ctx.target}`,
      remediation: "Aktifkan HTTPS/TLS, alihkan seluruh trafik HTTP ke HTTPS, dan aktifkan HSTS.",
      reference: "https://owasp.org/www-project-top-ten/",
      tags: ["tls", "transport"],
    },
  ];
}

/**
 * Built-in passive/deterministic checks. Always available — no external tooling.
 */
export async function runBuiltinChecks(ctx: CheckContext): Promise<Finding[]> {
  const findings: Finding[] = [];
  ctx.log(`Menghubungi target ${ctx.target} ...`);

  let base: SafeResponse | null = null;
  try {
    base = await safeGet(ctx.target, { timeoutMs: 15000, maxBytes: 512 * 1024 });
  } catch (e) {
    const tlsReason = tlsErrorReason(e);
    if (!tlsReason) {
      throw new Error(`Target tidak dapat dijangkau: ${fetchErrorDetail(e)}`);
    }
    ctx.log(`Koneksi HTTPS ditolak: ${tlsReason}`);

    // A raw TLS probe ignores verification, so it can still read the peer
    // certificate even though `fetch` refused the handshake.
    const certFindings = await analyseTls(ctx.target, ctx.log);
    const isExpiry = /kedaluwarsa|belum berlaku|expired|not yet valid/i.test(tlsReason);
    if (isExpiry && certFindings.length) {
      // analyseTls already yields a precise certificate finding for this case.
      findings.push(...certFindings);
    } else {
      // The certificate could not be trusted for another reason (self-signed,
      // broken chain, hostname mismatch). Record the rejection cause explicitly
      // so it is never lost behind an unrelated "expiring soon" note.
      findings.push({
        fingerprint: fingerprintOf("tls", "untrusted"),
        title: "Sertifikat TLS tidak dapat dipercaya",
        category: "A02:2021 Cryptographic Failures",
        cwe: "CWE-295",
        severity: "MEDIUM",
        surface: ctx.target,
        description: tlsReason,
        impact: "Klien tidak dapat memverifikasi identitas server, sehingga lalu lintas rentan terhadap penyadapan aktif.",
        evidence: tlsReason,
        remediation: "Terbitkan ulang sertifikat TLS dari CA tepercaya, lengkapi rantai sertifikat, dan pastikan nama host sesuai.",
        reference: "https://owasp.org/www-project-top-ten/",
        tags: ["tls", "transport"],
      });
      // Keep any additional certificate detail (e.g. it is also expiring soon).
      findings.push(...certFindings);
    }
    ctx.log("Pemeriksaan lain yang membutuhkan respons HTTPS dilewati karena handshake gagal.");
    return findings;
  }
  if (!base) return findings;

  ctx.log(`Respons dasar: HTTP ${base.status} (${base.headers["content-type"] ?? "tanpa content-type"})${base.chain.length > 1 ? ` · ${base.chain.length} hop redirect` : ""}`);

  findings.push(...analysePlainHttp(ctx));
  findings.push(...analyseHeaders(base));
  findings.push(...analyseBanner(base));
  findings.push(...analyseCookies(base));
  findings.push(...(await analyseTls(ctx.target, ctx.log)));
  ctx.log(`Cek pasif selesai: ${findings.length} temuan.`);

  if (ctx.profile !== "PASSIVE") {
    const files = await analyseSensitiveFiles(ctx);
    ctx.log(`Cek berkas sensitif: ${files.length} temuan.`);
    findings.push(...files);

    const cors = await analyseCors(ctx);
    if (cors.length) ctx.log(`CORS: ${cors.length} temuan.`);
    findings.push(...cors);

    const errs = await analyseErrorLeakage(ctx);
    if (errs.length) ctx.log(`Kebocoran error: ${errs.length} temuan.`);
    findings.push(...errs);

    const methods = await analyseMethods(ctx);
    if (methods.length) ctx.log(`Metode HTTP: ${methods.length} temuan.`);
    findings.push(...methods);
  }

  return findings;
}
