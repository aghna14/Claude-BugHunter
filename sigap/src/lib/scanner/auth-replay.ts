import "server-only";

import { safeGet } from "./ssrf";
import { fingerprintOf } from "./checks";
import { redactValue } from "./crypto";
import type { Finding } from "./types";
import type { ScannerConfig } from "./config";

/**
 * Authenticated replay for IDOR/BOLA — the only module that carries credentials.
 *
 * Safety rules baked in:
 *   - GET only. A write is never replayed.
 *   - Credentials are attached only to the target origin; `lockOrigin` aborts any
 *     redirect that leaves it, so a crafted 302 cannot leak a session cookie.
 *   - A positive result requires a caller-supplied marker that is unique to
 *     account A. Both identities must receive 2xx, account A's response must
 *     contain the marker, and account B's response must contain it too. Without
 *     that marker the module only logs observations and never creates a finding.
 *   - Identities and marker values never reach the log or the evidence.
 */
export type AuthReplayOptions = {
  identityA: string;
  identityB: string;
  markerA: string;
  endpoints: string[];
  objectIds: string[];
};

export type AuthReplayValidation =
  | { ok: true; value: AuthReplayOptions }
  | { ok: false; error: string };

const MAX_ENDPOINTS = 12;
const MAX_OBJECT_IDS = 50;

function cleanCookie(value: string): string {
  return value.trim().replace(/^cookie\s*:\s*/i, "").trim();
}

function sameOrigin(url: string, origin: string): boolean {
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
}

function hasPlaceholder(url: string): boolean {
  return url.includes("{id}") || /:id(\/|$|\?)/.test(url);
}

function injectId(url: string, id: string): string {
  const encoded = encodeURIComponent(id);
  return url.replace("{id}", encoded).replace(/:id(?=\/|$|\?)/, encoded);
}

export function validateAuthReplayOptions(raw: unknown, targetOrigin: string): AuthReplayValidation {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Data uji terautentikasi tidak valid." };
  const obj = raw as Record<string, unknown>;
  const identityA = typeof obj.identityA === "string" ? cleanCookie(obj.identityA) : "";
  const identityB = typeof obj.identityB === "string" ? cleanCookie(obj.identityB) : "";
  const markerA = typeof obj.markerA === "string" ? obj.markerA.trim() : "";
  const endpointsRaw = Array.isArray(obj.endpoints) ? obj.endpoints : [];
  const idsRaw = Array.isArray(obj.objectIds) ? obj.objectIds : [];

  if (!identityA || !identityB) return { ok: false, error: "Dua sesi (Cookie akun A dan B) wajib diisi." };
  if (identityA === identityB) return { ok: false, error: "Sesi akun A dan B harus berbeda." };
  if (/[\r\n]/.test(identityA) || /[\r\n]/.test(identityB)) {
    return { ok: false, error: "Nilai Cookie tidak boleh mengandung baris baru." };
  }
  if (markerA.length < 6) {
    return { ok: false, error: "Marker akun A wajib diisi minimal 6 karakter (nilai yang hanya terlihat oleh akun A)." };
  }

  const endpoints = [...new Set(endpointsRaw.map((v) => String(v).trim()).filter(Boolean))];
  if (endpoints.length === 0) return { ok: false, error: "Minimal satu endpoint uji dengan placeholder {id} diperlukan." };
  if (endpoints.length > MAX_ENDPOINTS) return { ok: false, error: `Maksimal ${MAX_ENDPOINTS} endpoint uji.` };
  for (const url of endpoints) {
    if (!sameOrigin(url, targetOrigin)) {
      return { ok: false, error: `Endpoint uji harus berada di origin target (${targetOrigin}): ${url}` };
    }
    if (!hasPlaceholder(url)) {
      return { ok: false, error: `Endpoint uji harus memuat placeholder {id}: ${url}` };
    }
  }

  const objectIds = [...new Set(idsRaw.map((v) => String(v).trim()).filter(Boolean))];
  if (objectIds.length === 0) return { ok: false, error: "Minimal satu ID objek milik akun A diperlukan." };
  if (objectIds.length > MAX_OBJECT_IDS) return { ok: false, error: `Maksimal ${MAX_OBJECT_IDS} ID objek.` };

  return { ok: true, value: { identityA, identityB, markerA, endpoints, objectIds } };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export async function runAuthReplay(args: {
  target: string;
  options: AuthReplayOptions;
  config: ScannerConfig;
  log: (msg: string) => void;
}): Promise<Finding[]> {
  const { target, options, config, log } = args;
  if (!config.enableAuthReplay) {
    log("Modul uji terautentikasi (IDOR/BOLA) dimatikan oleh konfigurasi.");
    return [];
  }

  let origin: string;
  try {
    origin = new URL(target).origin;
  } catch {
    log("Uji terautentikasi dilewati: target tidak valid.");
    return [];
  }

  const validated = validateAuthReplayOptions(options, origin);
  if (!validated.ok) {
    log(`Uji terautentikasi dilewati: ${validated.error}`);
    return [];
  }
  const { identityA, identityB, markerA, endpoints, objectIds } = validated.value;

  // 2 requests per (endpoint, id). Keep the total inside the configured budget.
  const maxPairs = Math.max(1, Math.min(40, Math.floor(config.maxProbes / 2) || 1));
  const pairs: { endpoint: string; id: string }[] = [];
  for (const endpoint of endpoints) {
    for (const id of objectIds) {
      if (pairs.length >= maxPairs) break;
      pairs.push({ endpoint, id });
    }
    if (pairs.length >= maxPairs) break;
  }

  log(
    `Uji terautentikasi: ${pairs.length} pasangan endpoint×ID (GET read-only), marker akun A ${markerA.length} karakter (tidak dicatat).`,
  );

  const confirmed = new Map<string, { ids: string[]; statuses: string[] }>();
  let enforced = 0;
  let inconclusive = 0;

  for (const pair of pairs) {
    let url: string;
    try {
      url = injectId(pair.endpoint, pair.id);
    } catch {
      continue;
    }
    if (!sameOrigin(url, origin)) {
      log(`Uji terautentikasi: ${pair.endpoint} keluar origin setelah injeksi ID — dilewati.`);
      continue;
    }

    await sleep(config.requestDelayMs);
    let a;
    let b;
    try {
      a = await safeGet(url, {
        headers: { cookie: identityA },
        lockOrigin: true,
        timeoutMs: 12000,
        maxBytes: 256 * 1024,
      });
    } catch {
      log(`Uji terautentikasi: akun A gagal mengambil ${url} — dilewati.`);
      continue;
    }
    await sleep(config.requestDelayMs);
    try {
      b = await safeGet(url, {
        headers: { cookie: identityB },
        lockOrigin: true,
        timeoutMs: 12000,
        maxBytes: 256 * 1024,
      });
    } catch {
      log(`Uji terautentikasi: akun B gagal mengambil ${url} — dilewati.`);
      continue;
    }

    const aOk = a.status >= 200 && a.status < 300;
    const bOk = b.status >= 200 && b.status < 300;
    if (b.status === 401 || b.status === 403) {
      enforced++;
      continue;
    }
    if (!aOk || !bOk) {
      inconclusive++;
      continue;
    }

    const ownedByA = a.body.includes(markerA);
    const leakedToB = b.body.includes(markerA);
    if (ownedByA && leakedToB) {
      const key = pair.endpoint;
      const entry = confirmed.get(key) ?? { ids: [], statuses: [] };
      entry.ids.push(pair.id);
      entry.statuses.push(`A=${a.status}/B=${b.status}`);
      confirmed.set(key, entry);
      log(`Uji terautentikasi: ⚠ ${url} — akun B membaca data milik akun A (marker cocok).`);
    } else if (leakedToB && !ownedByA) {
      log(`Uji terautentikasi: marker ditemukan pada respons B tetapi tidak pada A di ${url} — tidak diklaim.`);
      inconclusive++;
    } else if (bOk && !leakedToB) {
      log(`Uji terautentikasi: akun B tidak melihat marker pada ${url} — tidak ada indikasi BOLA.`);
    }
  }

  log(`Uji terautentikasi: ${confirmed.size} endpoint terkonfirmasi, ${enforced} request ditolak (401/403), ${inconclusive} tidak konklusif.`);

  const findings: Finding[] = [];
  for (const [endpoint, entry] of confirmed) {
    findings.push({
      fingerprint: fingerprintOf("bola", endpoint, origin),
      title: "Broken Object Level Authorization (BOLA/IDOR) terkonfirmasi",
      category: "A01:2021 Broken Access Control",
      cwe: "CWE-639",
      cvss: 8.1,
      severity: "HIGH",
      surface: endpoint,
      description:
        "Dua akun uji yang berbeda diberikan sesi terpisah. Akun B menerima HTTP 2xx dan melihat marker yang hanya dimiliki akun A " +
        "pada objek yang sama. Ini bukti objek tidak diverifikasi kepemilikannya di sisi server.",
      impact:
        "Pengguna terautentikasi mana pun dapat membaca objek milik pengguna/perangkat daerah lain dengan menebak atau mengganti ID. " +
        "Bila objek memuat data pribadi, dampaknya dapat meluas menjadi kebocoran data lintas instansi.",
      evidence:
        `Endpoint: ${endpoint}\n` +
        `ID terkonfirmasi: ${entry.ids.slice(0, 10).join(", ")}${entry.ids.length > 10 ? ` (+${entry.ids.length - 10})` : ""}\n` +
        `Status: ${entry.statuses.slice(0, 10).join(", ")}\n` +
        `Marker (diredaksi): ${redactValue(markerA)}\n` +
        `Sesi/kredensial tidak disimpan pada temuan ini.`,
      remediation:
        "Terapkan otorisasi tingkat objek pada setiap akses (kepemilikan/tenant check), gunakan ID acak yang tidak dapat ditebak, " +
        "dan tambahkan uji regresi dua akun untuk endpoint ber-ID.",
      reference: "https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/",
      tags: ["idor", "bola", "broken-access-control", "terkonfirmasi", "auth-replay"],
    });
  }

  return findings;
}