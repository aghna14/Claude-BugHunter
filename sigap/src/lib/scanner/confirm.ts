import "server-only";

import { probeOnce } from "./ssrf";
import { fingerprintOf } from "./checks";
import type { Finding } from "./types";
import type { ScannerConfig } from "./config";

/**
 * Deterministic open-redirect confirmation.
 *
 * For every redirect-like parameter discovered by the surface recon, ask the
 * target to redirect to a canary host we control the name of (`.invalid` is
 * guaranteed never to resolve). We read the Location header WITHOUT following
 * it, so the canary is never contacted. A 3xx whose Location host is exactly the
 * canary is proof the application trusts attacker-controlled redirect targets.
 */
const REDIRECT_PARAMS = new Set([
  "url",
  "uri",
  "next",
  "redirect",
  "redirect_uri",
  "redirect_url",
  "return",
  "returnurl",
  "return_url",
  "continue",
  "dest",
  "destination",
  "goto",
  "callback",
  "callback_url",
  "u",
  "link",
  "target",
]);

export type SurfaceCandidate = { url?: string; param?: string; source?: string };

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function hostOf(value: string | null): string {
  if (!value) return "";
  try {
    return new URL(value, "https://placeholder.invalid").host.toLowerCase();
  } catch {
    return "";
  }
}

export async function runRedirectChecks(args: {
  target: string;
  surfaces: SurfaceCandidate[];
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const { target, surfaces, config, log } = args;
  if (!config.enableRedirect) {
    log("Modul konfirmasi open-redirect dimatikan oleh konfigurasi.");
    return [];
  }

  let targetOrigin: string;
  try {
    targetOrigin = new URL(target).origin;
  } catch {
    log("Open-redirect check dilewati: target tidak valid.");
    return [];
  }

  const candidates: { url: string; param: string }[] = [];
  const seen = new Set<string>();
  for (const item of surfaces) {
    const param = (item.param ?? "").toLowerCase();
    if (!param || !REDIRECT_PARAMS.has(param)) continue;
    if (!item.url) continue;
    let base: URL;
    try {
      base = new URL(item.url);
    } catch {
      continue;
    }
    if (base.origin !== targetOrigin) continue;
    const key = `${base.origin}${base.pathname}|${param}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ url: base.toString(), param });
  }

  // The seed's own query string is also a legitimate surface.
  try {
    const seed = new URL(target);
    for (const [name] of seed.searchParams) {
      const param = name.toLowerCase();
      if (!REDIRECT_PARAMS.has(param)) continue;
      const key = `${seed.origin}${seed.pathname}|${param}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ url: seed.toString(), param: name });
    }
  } catch {
    /* validated earlier */
  }

  if (candidates.length === 0) {
    log("Open-redirect: tidak ada parameter redirect pada permukaan yang ditemukan — dilewati.");
    return [];
  }

  const canary = config.canaryHost.toLowerCase();
  const canaryUrl = `https://${canary}/linmas-redirect-probe`;
  const findings: Finding[] = [];
  let tested = 0;

  for (const candidate of candidates.slice(0, Math.min(config.maxProbes, 20))) {
    let probe: URL;
    try {
      probe = new URL(candidate.url);
      probe.searchParams.set(candidate.param, canaryUrl);
    } catch {
      continue;
    }
    tested++;
    await sleep(config.requestDelayMs);

    try {
      const res = await probeOnce(probe.toString(), { timeoutMs: 10000, maxBytes: 8192 });
      if (res.status < 300 || res.status >= 400) {
        log(`Open-redirect: parameter "${candidate.param}" -> HTTP ${res.status} (tidak mengalihkan).`);
        continue;
      }
      const locationHost = hostOf(res.location);
      if (locationHost !== canary) {
        log(`Open-redirect: parameter "${candidate.param}" -> HTTP ${res.status} ke ${locationHost || "(tanpa Location)"} (bukan canary).`);
        continue;
      }

      log(`Open-redirect: ⚠ parameter "${candidate.param}" mengalihkan ke canary (HTTP ${res.status}).`);
      findings.push({
        fingerprint: fingerprintOf("redirect", candidate.param, targetOrigin),
        title: `Open redirect terkonfirmasi pada parameter "${candidate.param}"`,
        category: "A01:2021 Broken Access Control",
        cwe: "CWE-601",
        cvss: 6.1,
        severity: "MEDIUM",
        surface: probe.toString(),
        description:
          `Parameter "${candidate.param}" menerima URL tujuan dari pengguna dan mengembalikan redirect ke host tersebut. ` +
          `Pengujian memakai canary ${canary} dan tidak pernah menghubungi host canary.`,
        impact:
          "Penyerang dapat memakai domain instansi sebagai jembatan phishing, dan bila alur OAuth/reset password memakai parameter ini, " +
          "token dapat dialihkan ke domain penyerang.",
        evidence: `GET ${probe.toString()}\n-> HTTP ${res.status}\nLocation: ${res.location ?? "(kosong)"}`,
        remediation:
          "Validasi tujuan redirect terhadap allowlist path/host internal, tolak URL absolut dan protokol-relatif, " +
          "atau gunakan pemetaan id tujuan di sisi server.",
        reference: "https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html",
        tags: ["open-redirect", "terkonfirmasi", "claude-bughunter"],
      });
    } catch {
      /* unreachable probe — not a finding */
    }
  }

  log(`Open-redirect: ${findings.length} konfirmasi dari ${tested} permintaan uji.`);
  return findings;
}