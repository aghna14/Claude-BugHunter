import "server-only";

import { fingerprintOf } from "./checks";
import { safeGet } from "./ssrf";
import type { Finding } from "./types";

/**
 * Passive login-page hardening check (read-only).
 *
 * This module never attempts a login and never submits a form. It only GETs a
 * handful of common login paths and inspects the returned HTML for *observable
 * hints*: an anti-CSRF token, a CAPTCHA widget, a cleartext form action, and a
 * GET-based credential form.
 *
 * Every result is an INFO-level candidate — CAPTCHA/rate-limits are frequently
 * enforced at the WAF/CDN layer or only after several failures, so these hints
 * must be confirmed manually before a status is raised. Active brute-force /
 * rate-limit testing is deliberately out of scope here.
 */

const CANDIDATE_PATHS = [
  "/login",
  "/signin",
  "/sign-in",
  "/masuk",
  "/auth/login",
  "/admin/login",
];
const MAX_PROBES = 4;

const PASSWORD_INPUT = /<input\b[^>]*type\s*=\s*["']?password/i;
const CAPTCHA = /recaptcha|grecaptcha|hcaptcha|turnstile|challenges\.cloudflare\.com/i;
const CSRF_TOKEN =
  /name\s*=\s*["'][^"']*(csrf|xsrf|token|authenticity|requestverification)[^"']*["']/i;
const FORM_BLOCK = /<form\b[^>]*>[\s\S]*?<\/form>/gi;
const ACTION_HTTP = /<form\b[^>]*\baction\s*=\s*["']http:\/\//i;
const FORM_GET = /<form\b[^>]*\bmethod\s*=\s*["']?get\b/i;

/** Form blocks that contain a password field — scopes the checks to the login form. */
function passwordForms(html: string): string[] {
  return (html.match(FORM_BLOCK) ?? []).filter((block) => PASSWORD_INPUT.test(block));
}

function finding(
  key: string,
  pageUrl: string,
  data: Omit<Finding, "fingerprint" | "surface" | "category" | "severity">,
): Finding {
  return {
    fingerprint: fingerprintOf("login-hardening", key, pageUrl).toLowerCase(),
    category: "A07:2021 Identification and Authentication Failures",
    severity: "INFO",
    surface: pageUrl,
    ...data,
  };
}

export async function runLoginHardeningChecks({
  target,
  log,
}: {
  target: string;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  let origin: string;
  try {
    origin = new URL(target).origin;
  } catch {
    return [];
  }

  log("Login hardening: mencari halaman login (pasif, tanpa percobaan login) ...");

  let page: { url: string; html: string } | null = null;
  let probed = 0;
  for (const path of CANDIDATE_PATHS) {
    if (probed >= MAX_PROBES) break;
    probed++;
    const url = `${origin}${path}`;
    let res;
    try {
      res = await safeGet(url, { timeoutMs: 10000, maxBytes: 256 * 1024 });
    } catch {
      continue;
    }
    if (res.status >= 400) continue;
    if (PASSWORD_INPUT.test(res.body)) {
      page = { url: res.finalUrl, html: res.body };
      break;
    }
  }

  if (!page) {
    log(`Login hardening: tidak menemukan formulir login pada ${probed} path umum — dilewati.`);
    return [];
  }

  log(`Login hardening: formulir login terdeteksi di ${page.url}.`);

  const findings: Finding[] = [];
  const forms = passwordForms(page.html);
  const scope = forms.length ? forms.join("\n") : page.html;

  if (!CAPTCHA.test(page.html)) {
    findings.push(
      finding("no-captcha", page.url, {
        title: "Tidak ditemukan indikasi CAPTCHA pada formulir login (heuristik)",
        cwe: "CWE-307",
        description:
          "HTML formulir login tidak memuat widget reCAPTCHA/hCaptcha/Turnstile. CAPTCHA bisa dipasang di WAF/CDN atau baru muncul setelah beberapa percobaan gagal, jadi ini hanya petunjuk.",
        impact:
          "Tanpa CAPTCHA atau pembatasan laju, formulir login lebih mudah dijadikan sasaran percobaan kredensial otomatis (credential stuffing).",
        evidence: `${page.url} · tidak ada pola recaptcha/hcaptcha/turnstile di HTML formulir login`,
        remediation:
          "Pertimbangkan CAPTCHA pada formulir login, atau pastikan rate-limit/lockout diterapkan di aplikasi maupun WAF. Konfirmasi manual sebelum menaikkan status.",
        tags: ["login", "captcha", "heuristic"],
      }),
    );
  }

  if (!CSRF_TOKEN.test(scope)) {
    findings.push(
      finding("no-csrf", page.url, {
        title: "Token anti-CSRF tidak terdeteksi pada formulir login (heuristik)",
        cwe: "CWE-352",
        description:
          "Tidak ditemukan input tersembunyi yang tampak seperti token anti-CSRF pada formulir login. Sebagian framework/SPA menanamkan token lewat header atau JavaScript, jadi ini hanya petunjuk.",
        impact: "Formulir login tanpa proteksi CSRF dapat memfasilitasi login-CSRF.",
        evidence: `${page.url} · tidak ada hidden input csrf/xsrf/token di formulir login`,
        remediation:
          "Pastikan proteksi CSRF aktif (token per-sesi atau atribut cookie SameSite). Konfirmasi manual.",
        tags: ["login", "csrf", "heuristic"],
      }),
    );
  }

  if (ACTION_HTTP.test(scope)) {
    findings.push(
      finding("cleartext-action", page.url, {
        title: "Formulir login mengirim kredensial ke URL HTTP (heuristik)",
        cwe: "CWE-319",
        description:
          "Atribut action formulir login menunjuk ke URL http:// meskipun halaman dimuat melalui HTTPS, sehingga kredensial berpotensi terkirim tanpa enkripsi.",
        impact: "Kredensial dapat disadap bila dikirim melalui koneksi HTTP.",
        evidence: `${page.url} · <form action=\"http://...\"> pada formulir login`,
        remediation: "Ubah action formulir ke URL HTTPS dan paksa HSTS.",
        tags: ["login", "cleartext", "heuristic"],
      }),
    );
  }

  if (FORM_GET.test(scope)) {
    findings.push(
      finding("form-get", page.url, {
        title: "Formulir login menggunakan metode GET (heuristik)",
        cwe: "CWE-598",
        description:
          "Formulir yang memuat kolom kata sandi memakai method=GET, sehingga nilai dapat muncul pada URL, riwayat peramban, dan log server.",
        impact: "Kata sandi berpotensi bocor lewat URL, riwayat, dan log.",
        evidence: `${page.url} · <form method=\"get\"> pada formulir login`,
        remediation: "Gunakan method=POST untuk formulir login.",
        tags: ["login", "method", "heuristic"],
      }),
    );
  }

  log(`Login hardening: ${findings.length} petunjuk (INFO) dari formulir login.`);
  return findings;
}