import "server-only";

import { safeGet } from "./ssrf";
import { parseForms, type CrawlForm } from "./crawl";

/**
 * Form-based authenticated scanning.
 *
 * The operator supplies a login URL, the credential field names (or leaves them
 * for auto-detection) and the credentials. Credentials are encrypted at rest in
 * ScanJob.options (AES-256-GCM) and removed from the row after the scan.
 *
 * The login POST follows the exact same SSRF guard as every other request and
 * never leaves the target origin (lockOrigin). We never log the password.
 */

export type LoginOptions = {
  loginUrl: string;
  usernameField?: string;
  passwordField?: string;
  username: string;
  password: string;
  successContains?: string;
  extraFields?: Record<string, string>;
};

export type LoginResult = { ok: boolean; cookie: string; detail: string; landingUrl?: string };

const USERNAME_HINT = /(user(name)?|email|e-mail|login|nik|nip|account|akun|identifier)/i;

function jarFrom(setCookies: string[]): Record<string, string> {
  const jar: Record<string, string> = {};
  for (const raw of setCookies) {
    const first = raw.split(";")[0]?.trim() ?? "";
    const eq = first.indexOf("=");
    if (eq <= 0) continue;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    if (name) jar[name] = value;
  }
  return jar;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function pickUsernameField(form: CrawlForm, explicit?: string): string | null {
  if (explicit) return explicit;
  const candidates = form.inputs.filter((i) => i.type !== "password" && i.type !== "hidden" && i.type !== "submit");
  const hinted = candidates.find((i) => USERNAME_HINT.test(i.name));
  if (hinted) return hinted.name;
  const text = candidates.find((i) => ["text", "email", "tel", "number"].includes(i.type));
  return text?.name ?? null;
}

function pickPasswordField(form: CrawlForm, explicit?: string): string | null {
  if (explicit) return explicit;
  return form.inputs.find((i) => i.type === "password")?.name ?? null;
}

/** Validate operator-supplied login settings before they are encrypted/stored. */
export function validateLoginOptions(
  raw: {
    loginUrl?: string;
    usernameField?: string;
    passwordField?: string;
    username?: string;
    password?: string;
    successContains?: string;
  },
  targetOrigin: string,
): { ok: true; value: LoginOptions } | { ok: false; error: string } {
  const username = (raw.username ?? "").trim();
  const password = raw.password ?? "";
  if (!username) return { ok: false, error: "Username login wajib diisi untuk scan ber-autentikasi." };
  if (!password) return { ok: false, error: "Password login wajib diisi untuk scan ber-autentikasi." };
  if (username.length > 200 || password.length > 400) return { ok: false, error: "Kredensial terlalu panjang." };

  let loginUrl = targetOrigin;
  if (raw.loginUrl?.trim()) {
    try {
      const candidate = new URL(raw.loginUrl.trim(), targetOrigin);
      if (candidate.origin !== targetOrigin) {
        return { ok: false, error: "URL login harus berada pada origin target yang sama." };
      }
      loginUrl = candidate.toString();
    } catch {
      return { ok: false, error: "URL login tidak valid." };
    }
  }

  const field = (value: string | undefined) => {
    const v = (value ?? "").trim();
    if (!v) return undefined;
    if (v.length > 100 || !/^[A-Za-z0-9_\-[\].]+$/.test(v)) return null;
    return v;
  };
  const usernameField = field(raw.usernameField);
  const passwordField = field(raw.passwordField);
  if (usernameField === null || passwordField === null) {
    return { ok: false, error: "Nama field login hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung." };
  }

  return {
    ok: true,
    value: {
      loginUrl,
      usernameField,
      passwordField,
      username,
      password,
      successContains: raw.successContains?.trim().slice(0, 200) || undefined,
    },
  };
}

export async function performLogin({
  options,
  target,
  log,
}: {
  options: LoginOptions;
  target: string;
  log: (msg: string) => void;
}): Promise<LoginResult> {
  let origin: string;
  try {
    origin = new URL(target).origin;
  } catch {
    return { ok: false, cookie: "", detail: "target tidak valid" };
  }

  // 1. Load the login page and locate the credential form.
  let page;
  try {
    page = await safeGet(options.loginUrl, { timeoutMs: 12_000, maxBytes: 512 * 1024, maxRedirects: 3, lockOrigin: true });
  } catch (e) {
    return { ok: false, cookie: "", detail: `halaman login tidak dapat diambil (${(e as Error).message})` };
  }

  const forms = parseForms(page.body, page.finalUrl || options.loginUrl);
  const form = forms.find((f) => f.hasPassword);
  if (!form) return { ok: false, cookie: "", detail: "formulir login (kolom password) tidak ditemukan" };

  const usernameField = pickUsernameField(form, options.usernameField);
  const passwordField = pickPasswordField(form, options.passwordField);
  if (!usernameField || !passwordField) {
    return { ok: false, cookie: "", detail: "field username/password tidak dapat ditentukan" };
  }

  // 2. Build the form body, carrying hidden fields (e.g. CSRF tokens) through.
  const body = new URLSearchParams();
  for (const input of form.inputs) {
    if (input.type === "submit" || input.type === "button" || input.type === "file") continue;
    if (input.name === usernameField || input.name === passwordField) continue;
    if (input.value) body.set(input.name, input.value);
  }
  body.set(usernameField, options.username);
  body.set(passwordField, options.password);
  for (const [k, v] of Object.entries(options.extraFields ?? {})) body.set(k, v);

  // 3. Submit. Redirects are not followed so the Set-Cookie on the 302 is visible
  //    and we cannot be bounced to another origin with the credentials.
  let res;
  try {
    res = await safeGet(form.action, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      maxBytes: 256 * 1024,
      maxRedirects: 0,
      followRedirect: false,
      lockOrigin: true,
    });
  } catch (e) {
    return { ok: false, cookie: "", detail: `POST login gagal (${(e as Error).message})` };
  }

  const jar = jarFrom(res.setCookies);
  const cookie = cookieHeader(jar);
  const location = res.headers["location"]
    ? (() => {
        try {
          return new URL(res.headers["location"], form.action).toString();
        } catch {
          return "";
        }
      })()
    : "";

  // 4. Success signals: a session cookie, and (if configured) a success marker.
  const markerOk = options.successContains ? `${res.body}\n${location}`.includes(options.successContains) : true;
  const looksRedirectedAway = Boolean(location) && !/login|signin|masuk|auth/i.test(new URL(location).pathname);

  if (!cookie && !(markerOk && looksRedirectedAway)) {
    return { ok: false, cookie: "", detail: "login tidak menghasilkan sesi (periksa kredensial/field)" };
  }
  if (!markerOk) {
    return { ok: false, cookie: "", detail: "penanda sukses login tidak ditemukan pada respons" };
  }

  log(`Scan ber-autentikasi: login berhasil (${Object.keys(jar).length} cookie sesi diterima).`);
  return { ok: true, cookie, detail: `${Object.keys(jar).length} cookie`, landingUrl: location || undefined };
}