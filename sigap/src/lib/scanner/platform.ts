import "server-only";

import { safeGet } from "./ssrf";
import { fingerprintOf } from "./checks";
import type { Finding } from "./types";
import type { ScannerConfig } from "./config";

/**
 * Platform / .well-known recon.
 *
 * Mirrors engine/recon.py::platform_recon, but every probe goes through LINMAS's
 * SSRF-guarded `safeGet`. Only concrete, defensible disclosures become findings:
 *   - Firebase bootstrap config (project/bucket/database identifiers)
 *   - OAuth/OIDC discovery documents that advertise dynamic client registration
 * security.txt and robots.txt are logged as surface hints, not findings.
 */
const WELLKNOWN = [
  "/__/firebase/init.json",
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/openid-configuration",
  "/.well-known/security.txt",
  "/security.txt",
  "/robots.txt",
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function parseJsonObject(body: string): Record<string, unknown> | null {
  const text = body.trim();
  if (!text.startsWith("{")) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function runPlatformChecks(args: {
  target: string;
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const { target, config, log } = args;
  if (!config.enablePlatform) {
    log("Modul platform/.well-known dimatikan oleh konfigurasi.");
    return [];
  }

  let origin: string;
  try {
    origin = new URL(target).origin;
  } catch {
    log("Platform recon dilewati: target tidak valid.");
    return [];
  }

  const findings: Finding[] = [];
  let probed = 0;

  for (const path of WELLKNOWN) {
    if (probed >= config.maxProbes) break;
    probed++;
    await sleep(config.requestDelayMs);
    let res;
    try {
      res = await safeGet(`${origin}${path}`, { timeoutMs: 10000, maxBytes: 256 * 1024 });
    } catch {
      continue;
    }
    if (res.status !== 200) continue;

    if (path === "/__/firebase/init.json") {
      const cfg = parseJsonObject(res.body);
      if (!cfg) continue;
      const projectId = typeof cfg.projectId === "string" ? cfg.projectId : "";
      const bucket = typeof cfg.storageBucket === "string" ? cfg.storageBucket : "";
      const databaseURL = typeof cfg.databaseURL === "string" ? cfg.databaseURL : "";
      if (!projectId && !bucket && !databaseURL) continue;
      log(`Platform: konfigurasi Firebase terekspos (projectId=${projectId || "-"}).`);
      findings.push({
        fingerprint: fingerprintOf("platform", "firebase", origin),
        title: "Konfigurasi Firebase terekspos di sisi klien",
        category: "A05:2021 Security Misconfiguration",
        cwe: "CWE-200",
        severity: "LOW",
        surface: `${origin}${path}`,
        description:
          "Bootstrap Firebase (projectId/storageBucket/databaseURL) dapat dibaca tanpa autentikasi. " +
          "Konfigurasi web Firebase memang publik, tetapi identifiers ini memudahkan enumerasi resource.",
        impact:
          "Bila Security Rules longgar, penyerang dapat membaca/menulis data Firebase. Temuan ini menjadi serius hanya jika aturan akses tidak ketat.",
        evidence: `projectId=${projectId || "-"} · storageBucket=${bucket || "-"}${databaseURL ? ` · databaseURL=${databaseURL}` : ""}`,
        remediation:
          "Pastikan Firebase Security Rules membatasi baca/tulis per pengguna, aktifkan App Check, dan tinjau izin Storage.",
        reference: "https://firebase.google.com/docs/rules",
        tags: ["platform", "firebase", "info-leak"],
      });
    } else if (path.includes("oauth") || path.includes("openid")) {
      const meta = parseJsonObject(res.body);
      if (!meta) continue;
      const registration = typeof meta.registration_endpoint === "string" ? meta.registration_endpoint : "";
      const issuer = typeof meta.issuer === "string" ? meta.issuer : "";
      if (registration) {
        log(`Platform: OIDC dynamic client registration terbuka (${registration}).`);
        findings.push({
          fingerprint: fingerprintOf("platform", "oidc-dcr", origin),
          title: "OIDC dynamic client registration terekspos",
          category: "A07:2021 Identification and Authentication Failures",
          cwe: "CWE-441",
          severity: "MEDIUM",
          surface: `${origin}${path}`,
          description:
            "Dokumen discovery OAuth/OIDC mengiklankan registration_endpoint sehingga klien baru dapat mendaftar sendiri.",
          impact:
            "Bila tidak dibatasi, penyerang dapat mendaftarkan klien OAuth dengan redirect_uri miliknya dan menyalahgunakan alur otorisasi.",
          evidence: `issuer=${issuer || "-"} · registration_endpoint=${registration}`,
          remediation:
            "Nonaktifkan dynamic client registration publik atau lindungi dengan autentikasi/allowlist redirect_uri.",
          reference: "https://datatracker.ietf.org/doc/html/rfc7591",
          tags: ["platform", "oauth", "oidc"],
        });
      } else {
        log(`Platform: OIDC discovery tersedia (issuer=${issuer || "-"}); registration_endpoint tidak diiklankan.`);
      }
    } else if (path.includes("security.txt")) {
      log("Platform: security.txt tersedia.");
    } else if (path === "/robots.txt") {
      const disallow = res.body
        .split(/\r?\n/)
        .filter((line) => /^\s*disallow\s*:/i.test(line))
        .map((line) => line.split(":").slice(1).join(":").trim())
        .filter((value) => value && value !== "/");
      if (disallow.length) {
        log(`Platform: robots.txt menyembunyikan ${disallow.length} path (petunjuk permukaan, bukan temuan): ${[...new Set(disallow)].slice(0, 6).join(", ")}`);
      }
    }
  }

  log(`Platform recon: ${probed} endpoint diperiksa, ${findings.length} temuan.`);
  return findings;
}