import "server-only";

import dns from "node:dns/promises";
import net from "node:net";

/**
 * SSRF guard for the scanner.
 *
 * The scan target is a URL registered against an OPD application, but the scanner
 * performs *active* HTTP requests from the portal server. Without a guard the scan
 * feature itself becomes an SSRF pivot into the internal network / cloud metadata.
 * We therefore hard-block private, loopback, link-local and reserved ranges unless
 * the operator explicitly opts in via SCANNER_ALLOW_PRIVATE=true (e.g. to assess an
 * internal staging host from a trusted network).
 */
const ALLOW_PRIVATE = process.env.SCANNER_ALLOW_PRIVATE === "true";

export function isAllowedPrivateScanning() {
  return ALLOW_PRIVATE;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isPrivateIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  const inRange = (cidr: string, bits: number) => {
    const base = ipv4ToInt(cidr)!;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (n & mask) === (base & mask);
  };
  return (
    inRange("0.0.0.0", 8) ||
    inRange("10.0.0.0", 8) ||
    inRange("100.64.0.0", 10) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.0.0.0", 24) ||
    inRange("192.0.2.0", 24) ||
    inRange("192.168.0.0", 16) ||
    inRange("198.18.0.0", 15) ||
    inRange("198.51.100.0", 24) ||
    inRange("203.0.113.0", 24) ||
    inRange("224.0.0.0", 4) ||
    inRange("240.0.0.0", 4) ||
    ip === "255.255.255.255"
  );
}

function isPrivateIpv6(ip: string): boolean {
  const v = ip.toLowerCase().split("%")[0];
  if (v === "::1" || v === "::") return true;
  if (v.startsWith("fe80") || v.startsWith("fec0")) return true; // link-local
  if (v.startsWith("fc") || v.startsWith("fd")) return true; // unique local
  if (v.startsWith("ff")) return true; // multicast
  // IPv4-mapped ::ffff:a.b.c.d
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  return false;
}

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true; // unknown → fail closed
}

/**
 * Validate a URL before any request is made. Throws a human-readable error when the
 * target is not scannable.
 */
export async function assertScannableUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("URL target tidak valid. Sertakan skema http:// atau https://");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Hanya URL dengan skema http/https yang boleh dipindai.");
  }
  if (ALLOW_PRIVATE) return url;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const literal = net.isIP(host);
  let addresses: string[];
  if (literal) {
    addresses = [host];
  } else {
    try {
      addresses = (await dns.lookup(host, { all: true })).map((a) => a.address);
    } catch {
      throw new Error(`Nama host "${host}" tidak dapat di-resolve (tidak ada alamat IP).`);
    }
  }
  if (addresses.length === 0) throw new Error(`Nama host "${host}" tidak dapat di-resolve.`);

  const blocked = addresses.filter(isPrivateIp);
  if (blocked.length) {
    throw new Error(
      `Target mengarah ke alamat internal/privat (${blocked.join(", ")}). ` +
        `Pemindaian alamat internal diblokir untuk mencegah SSRF. Set SCANNER_ALLOW_PRIVATE=true bila ini disengaja.`,
    );
  }
  return url;
}

export type SafeResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
  finalUrl: string;
  chain: string[];
  truncated: boolean;
  /** Raw Set-Cookie headers from the final response (empty when none). */
  setCookies: string[];
};

const DEFAULT_UA = "LINMAS-SecurityScanner/1.0 (+Diskominfo Ciamis; authorized assessment)";

/**
 * Fetch with manual, re-validated redirects and a response-size cap. Each hop is
 * checked by assertScannableUrl so a redirect cannot smuggle us into the internal net.
 */
export async function safeGet(
  rawUrl: string,
  opts: {
    timeoutMs?: number;
    maxBytes?: number;
    headers?: Record<string, string>;
    method?: string;
    maxRedirects?: number;
    /**
     * When the request carries credentials (Cookie/Authorization), a redirect to
     * another origin would leak them. With lockOrigin, any hop that leaves the
     * starting origin throws instead of being followed.
     */
    lockOrigin?: boolean;
    /** Form-encoded / JSON body for a POST (login flows). */
    body?: string;
    /** When false, a 3xx response is returned as-is instead of being followed. */
    followRedirect?: boolean;
  } = {},
): Promise<SafeResponse> {
  const {
    timeoutMs = 15000,
    maxBytes = 512 * 1024,
    headers = {},
    method = "GET",
    maxRedirects = 3,
    lockOrigin = false,
    body,
    followRedirect = true,
  } = opts;
  const chain: string[] = [];
  let current = rawUrl;
  let origin = "";
  try {
    origin = new URL(rawUrl).origin;
  } catch {
    /* assertScannableUrl below reports the real error */
  }

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertScannableUrl(current);
    if (lockOrigin && origin && url.origin !== origin) {
      throw new Error(`Redirect lintas-origin ke ${url.origin} diblokir saat membawa kredensial.`);
    }
    chain.push(url.toString());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(url.toString(), {
        method,
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": DEFAULT_UA, accept: "*/*", ...headers },
        ...(body !== undefined ? { body } : {}),
      });
    } finally {
      clearTimeout(timer);
    }

    const rawSetCookie = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    const setCookies = typeof rawSetCookie === "function" ? rawSetCookie.call(res.headers) : [];

    if (followRedirect && [301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!loc) throw new Error(`Redirect tanpa header Location dari ${url.toString()}`);
      current = new URL(loc, url).toString();
      continue;
    }

    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    let truncated = false;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            chunks.push(value.slice(0, Math.max(0, maxBytes - (total - value.byteLength))));
            truncated = true;
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }
    }
    const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
    const headerObj: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headerObj[k.toLowerCase()] = headerObj[k.toLowerCase()] ? `${headerObj[k.toLowerCase()]}, ${v}` : v;
    });
    return { status: res.status, headers: headerObj, body: text, finalUrl: url.toString(), chain, truncated, setCookies };
  }
  throw new Error(`Terlalu banyak redirect (> ${maxRedirects}) saat memindai ${rawUrl}`);
}

function headerObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((v, k) => {
    const key = k.toLowerCase();
    out[key] = out[key] ? `${out[key]}, ${v}` : v;
  });
  return out;
}

export type ProbeResponse = {
  status: number;
  headers: Record<string, string>;
  location: string | null;
  body: string;
  finalUrl: string;
  truncated: boolean;
};

/**
 * Single request that NEVER follows a redirect. Used by confirmation checks that
 * need to inspect the Location header itself (open redirect) and by the OpenAPI
 * auth sweep, where following a 302 to /login would hide the server's real answer.
 *
 * The target URL is still SSRF-validated before the request.
 */
export async function probeOnce(
  rawUrl: string,
  opts: { timeoutMs?: number; maxBytes?: number; headers?: Record<string, string>; method?: string } = {},
): Promise<ProbeResponse> {
  const { timeoutMs = 12000, maxBytes = 256 * 1024, headers = {}, method = "GET" } = opts;
  const url = await assertScannableUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      redirect: "manual",
      signal: controller.signal,
      headers: { "user-agent": DEFAULT_UA, accept: "*/*", ...headers },
    });
  } finally {
    clearTimeout(timer);
  }

  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          chunks.push(value.slice(0, Math.max(0, maxBytes - (total - value.byteLength))));
          truncated = true;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }
  }
  const body = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
  return {
    status: res.status,
    headers: headerObject(res.headers),
    location: res.headers.get("location"),
    body,
    finalUrl: url.toString(),
    truncated,
  };
}
