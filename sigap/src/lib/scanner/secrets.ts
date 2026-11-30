import "server-only";

import { safeGet } from "./ssrf";
import type { Finding, Severity } from "./types";
import type { ScannerConfig } from "./config";
import { fingerprintOf } from "./checks";

/**
 * Client-side secret exposure.
 *
 * Ports the 48-pattern catalog from Claude-BugHunter's
 * skills/offensive-osint/scripts/secret_scan.py into TypeScript. The HTML and
 * same-origin JavaScript bundles are fetched through LINMAS's SSRF-guarded
 * `safeGet`, so every hop is IP-checked. Values are ALWAYS redacted before they
 * reach the database, the UI or a report.
 *
 * A pattern match is concrete evidence that a credential-shaped string is
 * shipped to the browser. It is not proof the credential is still valid — the
 * finding says so explicitly and never attempts to use the value.
 */

type RawSeverity = "critical" | "high" | "medium" | "low";

type SecretPattern = {
  name: string;
  label: string;
  severity: RawSeverity;
  category: string;
  regex: RegExp;
};

const P = (name: string, label: string, severity: RawSeverity, category: string, source: string, flags = "g"): SecretPattern => ({
  name,
  label,
  severity,
  category,
  regex: new RegExp(source, flags),
});

export const SECRET_PATTERNS: SecretPattern[] = [
  // AWS
  P("AWS_ACCESS_KEY", "AWS access key", "critical", "aws", String.raw`\b(AKIA|ASIA)[0-9A-Z]{16}\b`),
  P("AWS_SECRET_TYPED", "AWS secret access key", "critical", "aws", String.raw`aws[_\-]?secret[_\-]?access[_\-]?key['"\s:=]+([A-Za-z0-9/+=]{40})`, "gi"),
  P("AWS_SECRET_LOOSE", "AWS secret (pola longgar)", "high", "aws", String.raw`aws(.{0,20})?(secret|sk)["'=: ]+([0-9a-z/+=]{40})`, "gi"),
  // GCP
  P("GCP_SERVICE_ACCOUNT", "Kunci service account GCP", "critical", "gcp", String.raw`"type"\s*:\s*"service_account"`),
  P("GOOGLE_API_KEY", "Google/Firebase API key", "high", "gcp", String.raw`\bAIza[0-9A-Za-z_\-]{35}\b`),
  // GitHub
  P("GH_PAT_CLASSIC", "GitHub personal access token", "critical", "github", String.raw`\bghp_[A-Za-z0-9]{36}\b`),
  P("GH_PAT_FINEGRAINED", "GitHub fine-grained token", "critical", "github", String.raw`\bgithub_pat_[A-Za-z0-9_]{82}\b`),
  P("GH_OAUTH", "GitHub OAuth token", "high", "github", String.raw`\bgho_[A-Za-z0-9]{36}\b`),
  P("GH_S2S", "GitHub server token", "high", "github", String.raw`\bgh[usr]_[A-Za-z0-9]{36,}\b`),
  // Stripe
  P("STRIPE_LIVE", "Stripe live secret key", "critical", "stripe", String.raw`\bsk_live_[0-9A-Za-z]{24,}\b`),
  P("STRIPE_TEST", "Stripe test secret key", "low", "stripe", String.raw`\bsk_test_[0-9A-Za-z]{24,}\b`),
  // Slack
  P("SLACK_TOKEN", "Slack token", "high", "slack", String.raw`\bxox[abpors]-[0-9A-Za-z\-]{10,48}\b`),
  P("SLACK_WEBHOOK", "Slack incoming webhook", "medium", "slack", String.raw`https://hooks\.slack\.com/services/T[A-Z0-9]+/B[A-Z0-9]+/[A-Za-z0-9]+`),
  // Email services
  P("SENDGRID", "SendGrid API key", "high", "email_svc", String.raw`\bSG\.[A-Za-z0-9_\-]{22}\.[A-Za-z0-9_\-]{43}\b`),
  P("MAILGUN_V1", "Mailgun API key", "high", "email_svc", String.raw`\bkey-[0-9a-zA-Z]{32}\b`),
  P("MAILGUN_LOOSE", "Mailgun key (pola longgar)", "high", "email_svc", String.raw`\bkey-[0-9a-f]{32}\b`),
  // Twilio
  P("TWILIO_API", "Twilio API key", "high", "twilio", String.raw`\bSK[0-9a-fA-F]{32}\b`),
  P("TWILIO_SID", "Twilio account SID", "medium", "twilio", String.raw`\bAC[a-f0-9]{32}\b`),
  P("TWILIO_AUTH", "Twilio auth token", "high", "twilio", String.raw`twilio(.{0,20})?(auth|token)["'=: ]+([a-f0-9]{32})`, "gi"),
  // PaaS / Firebase
  P("HEROKU_API", "Heroku API key", "medium", "paas", String.raw`heroku(.{0,20})?api["'=: ]+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})`, "gi"),
  P("FIREBASE_URL", "URL Realtime Database Firebase", "low", "firebase", String.raw`\bhttps?://[a-z0-9\-]+\.firebaseio\.com\b`),
  // Tokens / auth headers
  P("JWT", "JSON Web Token", "medium", "jwt", String.raw`\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b`),
  P("BEARER_AUTH", "Header Authorization Bearer", "medium", "bearer", String.raw`authorization["'=: ]+bearer\s+[A-Za-z0-9._\-]{20,}`, "gi"),
  P("BASIC_AUTH_URL", "Kredensial pada URL (Basic Auth)", "medium", "basic_auth", String.raw`https?://[^/\s:@]+:[^/\s:@]+@[^/\s]+`),
  // Private keys
  P("RSA_PRIVKEY", "RSA private key", "critical", "private_key", String.raw`-----BEGIN RSA PRIVATE KEY-----`),
  P("EC_PRIVKEY", "EC private key", "critical", "private_key", String.raw`-----BEGIN EC PRIVATE KEY-----`),
  P("OPENSSH_PRIVKEY", "OpenSSH private key", "critical", "private_key", String.raw`-----BEGIN OPENSSH PRIVATE KEY-----`),
  P("GENERIC_PRIVKEY", "Private key", "critical", "private_key", String.raw`-----BEGIN (DSA |PGP |)PRIVATE KEY-----`),
  // Generic assignment
  P("GENERIC_API_KEY", "API key / token generik", "medium", "generic", String.raw`(?:api[_\-]?key|apikey|api_secret|access_token|secret[_\-]?token)['"\s:=]+["']([A-Za-z0-9+/=_\-]{24,})["']`, "gi"),
  // AI APIs
  P("ANTHROPIC_API", "Anthropic API key", "critical", "ai_api", String.raw`\bsk-ant-(?:api03|admin01)-[A-Za-z0-9_\-]{93,}\b`),
  P("OPENAI_LEGACY", "OpenAI API key (legacy)", "critical", "ai_api", String.raw`\bsk-[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}\b`),
  P("OPENAI_PROJECT", "OpenAI project key", "critical", "ai_api", String.raw`\bsk-proj-[A-Za-z0-9_\-]{40,}T3BlbkFJ[A-Za-z0-9_\-]{40,}\b`),
  P("OPENAI_SESSION", "OpenAI session token", "high", "ai_api", String.raw`\bsess-[A-Za-z0-9]{40}\b`),
  P("HUGGINGFACE", "Hugging Face token", "high", "ai_api", String.raw`\bhf_[A-Za-z0-9]{30,}\b`),
  // Cloud infra
  P("CLOUDFLARE_API", "Cloudflare API key", "critical", "infra_api", String.raw`cf[_\-]?api[_\-]?key['"\s:=]+([a-f0-9]{37})`, "gi"),
  P("DIGITALOCEAN", "DigitalOcean token", "high", "infra_api", String.raw`\bdop_v1_[a-f0-9]{64}\b`),
  // Package registries
  P("NPM_TOKEN", "npm token", "high", "package_registry", String.raw`\bnpm_[A-Za-z0-9]{36}\b`),
  P("PYPI_TOKEN", "PyPI token", "high", "package_registry", String.raw`\bpypi-AgENdGV[A-Za-z0-9_\-]+\b`),
  P("DOCKER_HUB_PAT", "Docker Hub token", "high", "package_registry", String.raw`\bdckr_pat_[A-Za-z0-9_\-]{27,}\b`),
  // SaaS
  P("ATLASSIAN_TOKEN", "Atlassian API token", "high", "saas_api", String.raw`\bATATT3xFfGF0[A-Za-z0-9_\-]{180,}\b`),
  P("LINEAR_API", "Linear API key", "medium", "saas_api", String.raw`\blin_api_[A-Za-z0-9]{40}\b`),
  // Observability
  P("NEWRELIC_LICENSE", "New Relic license key", "medium", "observability", String.raw`\b(?:NRAA|NRAK|NRBR)-[A-F0-9]{27}\b`),
  P("DATADOG_API", "Datadog API key", "high", "observability", String.raw`dd[_\-]?api[_\-]?key['"\s:=]+([a-f0-9]{32})`, "gi"),
  P("SENTRY_DSN", "Sentry DSN", "low", "observability", String.raw`https://[a-f0-9]+@o[0-9]+\.ingest\.sentry\.io/[0-9]+`),
  // Tunnels / bots
  P("NGROK_AUTH", "Ngrok auth token", "medium", "tunneling", String.raw`\b[12][A-Za-z0-9]{26}_[A-Za-z0-9]{32,}\b`),
  P("DISCORD_BOT", "Discord bot token", "high", "bot_token", String.raw`\b[MN][A-Za-z\d]{23}\.[\w\-]{6}\.[\w\-]{27}\b`),
  P("TELEGRAM_BOT", "Telegram bot token", "high", "bot_token", String.raw`\b\d{8,10}:[A-Za-z0-9_\-]{35}\b`),
];

const NOISE = /EXAMPLE|YOUR_|XXXX|\.\.\.|<[^>]+>|process\.env|import\.meta|REDACTED|placeholder/i;

export type SecretHit = {
  pattern: string;
  label: string;
  severity: RawSeverity;
  category: string;
  redacted: string;
  source: string;
  line: number;
};

export function redactSecret(value: string): string {
  const v = value.trim();
  if (v.length <= 10) return "****";
  return `${v.slice(0, 4)}…${v.slice(-4)}`;
}

export function scanTextForSecrets(text: string, source: string): SecretHit[] {
  const out: SecretHit[] = [];
  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    let guard = 0;
    while ((match = pattern.regex.exec(text)) !== null && guard < 50) {
      guard++;
      const token = match[0];
      const window = text.slice(Math.max(0, match.index - 12), Math.min(text.length, match.index + token.length + 12));
      if (NOISE.test(token) || NOISE.test(window)) continue;
      const line = text.slice(0, match.index).split("\n").length;
      out.push({
        pattern: pattern.name,
        label: pattern.label,
        severity: pattern.severity,
        category: pattern.category,
        redacted: redactSecret(token),
        source,
        line,
      });
    }
  }
  return out;
}

const SCRIPT_SRC = /<script[^>]+src=["']([^"']+)["']/gi;

function sameOrigin(raw: string, base: string): boolean {
  try {
    return new URL(raw, base).origin === new URL(base).origin;
  } catch {
    return false;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function severityFor(raw: RawSeverity): Severity {
  if (raw === "critical" || raw === "high") return "HIGH";
  if (raw === "medium") return "MEDIUM";
  return "LOW";
}

export async function runSecretChecks(args: {
  target: string;
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const { target, config, log } = args;
  if (!config.enableSecrets) {
    log("Modul secret scanning dimatikan oleh konfigurasi.");
    return [];
  }

  let html = "";
  let finalUrl = target;
  try {
    const base = await safeGet(target, { timeoutMs: 15000, maxBytes: 1200 * 1024 });
    html = base.body;
    finalUrl = base.finalUrl;
  } catch (e) {
    log(`Secret scan dilewati: halaman utama tidak dapat diambil (${(e as Error).message}).`);
    return [];
  }

  const docs: { url: string; text: string }[] = [{ url: finalUrl, text: html }];
  const bundles: string[] = [];
  SCRIPT_SRC.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SCRIPT_SRC.exec(html)) !== null) {
    const raw = m[1];
    if (!/\.js(\?|$)/i.test(raw)) continue;
    let abs: string;
    try {
      abs = new URL(raw, finalUrl).toString();
    } catch {
      continue;
    }
    if (!sameOrigin(abs, finalUrl) || bundles.includes(abs)) continue;
    bundles.push(abs);
  }
  const chosen = bundles.slice(0, config.maxJsBundles);
  log(`Secret scan: memindai HTML + ${chosen.length} bundle JS (maks ${config.maxJsBundles}).`);

  let scannedBytes = html.length;
  for (const url of chosen) {
    if (scannedBytes > 6 * 1024 * 1024) {
      log("Secret scan: batas total 6 MB tercapai, sisa bundle dilewati.");
      break;
    }
    await sleep(config.requestDelayMs);
    try {
      const res = await safeGet(url, { timeoutMs: 12000, maxBytes: 1500 * 1024 });
      if (res.status >= 400) continue;
      docs.push({ url, text: res.body });
      scannedBytes += res.body.length;
    } catch {
      /* one unreachable bundle must not fail the scan */
    }
  }

  const hits: SecretHit[] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    for (const hit of scanTextForSecrets(doc.text, doc.url)) {
      const key = `${hit.pattern}|${hit.redacted}|${hit.source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(hit);
    }
  }

  log(`Secret scan: ${hits.length} kemunculan kredensial (nilai diredaksi) pada ${docs.length} dokumen.`);
  if (hits.length === 0) return [];

  const groups = new Map<string, SecretHit[]>();
  for (const hit of hits) {
    const list = groups.get(hit.pattern) ?? [];
    list.push(hit);
    groups.set(hit.pattern, list);
  }

  const findings: Finding[] = [];
  let host = target;
  try {
    host = new URL(finalUrl).host;
  } catch {
    /* keep target */
  }
  for (const [pattern, list] of [...groups.entries()].slice(0, 12)) {
    const first = list[0];
    const severity = severityFor(first.severity);
    const sources = [...new Set(list.map((h) => h.source))].slice(0, 6);
    const samples = [...new Set(list.map((h) => h.redacted))].slice(0, 5);
    findings.push({
      fingerprint: fingerprintOf("secret", pattern, host),
      title: `Kredensial sensitif terekspos di kode klien: ${first.label}`,
      category: "A05:2021 Security Misconfiguration",
      cwe: "CWE-798",
      cvss: severity === "HIGH" ? 8.1 : severity === "MEDIUM" ? 5.3 : 3.1,
      severity,
      surface: sources[0] ?? finalUrl,
      description:
        `Pola "${pattern}" (${first.category}) ditemukan pada HTML/bundle JavaScript yang dapat diakses tanpa autentikasi. ` +
        `Nilai sengaja diredaksi. Kecocokan pola adalah bukti paparan kredensial, bukan bukti bahwa kredensial masih aktif.`,
      impact:
        "Kredensial yang valid dapat disalahgunakan untuk mengakses layanan cloud/pihak ketiga atas nama instansi, " +
        "membaca data, atau menimbulkan biaya. Auditor harus memverifikasi status kredensial secara manual.",
      evidence:
        `Ditemukan ${list.length} kemunculan pada ${sources.length} sumber.\n` +
        `Contoh (diredaksi): ${samples.join(", ")}\n` +
        `Sumber:\n${sources.map((s) => `- ${s}`).join("\n")}`,
      remediation:
        "Rotasi/cabut kredensial tersebut, pindahkan ke variabel lingkungan sisi server, bersihkan nilai dari riwayat build, " +
        "dan batasi kunci pihak ketiga berdasarkan origin/referrer bila tetap harus publik.",
      reference: "https://owasp.org/www-community/vulnerabilities/Use_of_hard-coded_password",
      tags: ["secret", "exposure", "claude-bughunter", first.category],
    });
  }

  log(`Secret scan menyumbang ${findings.length} temuan paparan kredensial.`);
  return findings;
}