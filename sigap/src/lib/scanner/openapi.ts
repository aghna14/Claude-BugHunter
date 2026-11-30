import "server-only";

import { probeOnce, safeGet } from "./ssrf";
import { fingerprintOf } from "./checks";
import type { Finding } from "./types";
import type { ScannerConfig } from "./config";

/**
 * OpenAPI/Swagger discovery + unauthenticated auth-enforcement sweep.
 *
 * Mirrors engine/recon.py::openapi_recon + auth_enforcement_sweep, implemented
 * in Node so every request passes LINMAS's SSRF guard. Only GET operations are
 * probed, and only operations the spec itself declares as secured. A response
 * that reaches the handler/validation (200/201/202/204/422) without credentials
 * is a reproducible broken-function-level-authorization finding — not a guess.
 */
const OPENAPI_PATHS = [
  "/openapi.json",
  "/swagger.json",
  "/api/openapi.json",
  "/v1/openapi.json",
  "/swagger/v1/swagger.json",
  "/api/v1/openapi.json",
  "/api-docs",
];

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function sameAuthority(base: string, candidate: string): boolean {
  try {
    return new URL(base).host === new URL(candidate).host;
  } catch {
    return false;
  }
}

function specPathFitsAuthority(base: string, path: string): boolean {
  // A path key is untrusted. `users/{id}` or `@evil/x` can rewrite the authority
  // when concatenated; only accept keys that stay on the base host.
  if (!path.startsWith("/")) return false;
  return sameAuthority(base, base + path);
}

type SweepOperation = {
  path: string;
  method: string;
  secured: boolean;
  requiredQuery: string[];
  pathParams: string[];
};

function collectOperations(spec: JsonObject): SweepOperation[] {
  const paths = isObject(spec.paths) ? spec.paths : {};
  const globalSecurity = Array.isArray(spec.security) && spec.security.length > 0;
  const out: SweepOperation[] = [];

  for (const [path, methodsRaw] of Object.entries(paths)) {
    if (!isObject(methodsRaw)) continue;
    for (const [method, opRaw] of Object.entries(methodsRaw)) {
      const methodLower = method.toLowerCase();
      if (!["get", "post", "put", "patch", "delete"].includes(methodLower)) continue;
      if (!isObject(opRaw)) continue;

      const opSecurity = opRaw.security;
      const secured =
        (Array.isArray(opSecurity) && opSecurity.length > 0) || (!Array.isArray(opSecurity) && globalSecurity);
      if (!secured) continue;

      const parameters = Array.isArray(opRaw.parameters) ? opRaw.parameters.filter(isObject) : [];
      const requiredQuery = parameters
        .filter((p) => p.in === "query" && p.required === true && typeof p.name === "string")
        .map((p) => String(p.name));
      const pathParams = parameters
        .filter((p) => p.in === "path" && typeof p.name === "string")
        .map((p) => String(p.name));

      out.push({ path, method: methodLower, secured, requiredQuery, pathParams });
    }
  }
  return out;
}

function buildProbeUrl(base: string, op: SweepOperation, junk: string): string | null {
  if (!specPathFitsAuthority(base, op.path)) return null;
  let url = `${base}${op.path}`;
  for (const name of op.pathParams) {
    url = url.replace(`{${name}}`, encodeURIComponent(junk));
  }
  // Path templates sometimes use implicit `{id}` without a parameters entry.
  url = url.replace(/\{[^}]*\}/g, encodeURIComponent(junk));
  const query = op.requiredQuery.map((name) => `${encodeURIComponent(name)}=${encodeURIComponent(junk)}`);
  if (query.length) url += (url.includes("?") ? "&" : "?") + query.join("&");
  return url;
}

const BROKEN_STATUSES = new Set([200, 201, 202, 204, 422]);

export async function runOpenApiChecks(args: {
  target: string;
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const { target, config, log } = args;
  if (!config.enableOpenapi) {
    log("Modul OpenAPI auth-sweep dimatikan oleh konfigurasi.");
    return [];
  }

  let origin: string;
  try {
    origin = new URL(target).origin;
  } catch {
    log("OpenAPI check dilewati: target tidak valid.");
    return [];
  }

  let spec: JsonObject | null = null;
  let specUrl = "";

  for (const path of OPENAPI_PATHS) {
    await sleep(config.requestDelayMs);
    let res;
    try {
      res = await safeGet(`${origin}${path}`, { timeoutMs: 12000, maxBytes: 1500 * 1024 });
    } catch {
      continue;
    }
    if (res.status !== 200) continue;
    const body = res.body.trim();
    if (!body.startsWith("{")) continue;
    try {
      const parsed = JSON.parse(body);
      if (isObject(parsed) && isObject(parsed.paths) && Object.keys(parsed.paths).length > 0) {
        spec = parsed;
        specUrl = `${origin}${path}`;
        log(`OpenAPI: spesifikasi ditemukan di ${path} ("${String((isObject(parsed.info) && parsed.info.title) || "API")}").`);
        break;
      }
    } catch {
      /* not JSON */
    }
  }

  if (!spec) {
    log("OpenAPI: tidak ada spesifikasi yang dapat dibaca — auth-sweep dilewati.");
    return [];
  }

  const operations = collectOperations(spec);
  const secureGets = operations.filter((op) => op.secured && op.method === "get");
  log(`OpenAPI: ${operations.length} operasi dideklarasikan (${secureGets.length} GET "secured" akan diuji tanpa kredensial).`);

  const broken: { url: string; status: number; path: string }[] = [];
  let tested = 0;
  const junk = "zzz-linmas-nonexistent-00000";

  for (const op of secureGets.slice(0, Math.max(0, config.maxProbes))) {
    const url = buildProbeUrl(origin, op, junk);
    if (!url || !sameAuthority(origin, url)) continue;
    tested++;
    await sleep(config.requestDelayMs);
    try {
      const res = await probeOnce(url, { timeoutMs: 10000, maxBytes: 8192 });
      if (BROKEN_STATUSES.has(res.status)) {
        broken.push({ url, status: res.status, path: `${op.method.toUpperCase()} ${op.path}` });
        log(`OpenAPI: ⚠ ${op.method.toUpperCase()} ${op.path} -> ${res.status} TANPA autentikasi (tidak ditegakkan).`);
      }
    } catch {
      /* network error: do not judge */
    }
  }

  log(`OpenAPI auth-sweep: ${broken.length}/${tested} operasi "secured" tidak menegakkan autentikasi.`);

  if (broken.length === 0) {
    if (tested > 0) log("OpenAPI auth-sweep: tidak ada autentikasi yang bocor pada operasi yang diuji.");
    return [];
  }

  return [
    {
      fingerprint: fingerprintOf("openapi", "auth-enforcement", origin),
      title: "Autentikasi tidak ditegakkan pada operasi API yang dideklarasikan aman",
      category: "A01:2021 Broken Access Control",
      cwe: "CWE-306",
      cvss: 8.1,
      severity: "HIGH",
      surface: specUrl,
      description:
        "Spesifikasi OpenAPI menyatakan operasi berikut membutuhkan autentikasi (security scheme), tetapi permintaan GET " +
        "tanpa kredensial tetap mencapai handler/validasi server. Ini adalah broken function-level authorization yang dapat direproduksi.",
      impact:
        "Penyerang tanpa akun dapat memanggil operasi API internal dan berpotensi membaca data atau memicu aksi yang seharusnya terbatas. " +
        "Hanya operasi GET yang diuji; operasi tulis tidak disentuh.",
      evidence: `${broken.length} dari ${tested} operasi "secured" merespons tanpa autentikasi:\n${broken
        .slice(0, 20)
        .map((b) => `- ${b.path} -> HTTP ${b.status}`)
        .join("\n")}`,
      remediation:
        "Terapkan autentikasi/otorisasi default-deny pada seluruh operasi (middleware atau dependency per-route), " +
        "verifikasi ulang setiap path, dan tambahkan uji regresi yang memastikan 401/403 tanpa token.",
      reference: "https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/",
      tags: ["openapi", "bfla", "broken-access-control", "terkonfirmasi"],
    },
  ];
}