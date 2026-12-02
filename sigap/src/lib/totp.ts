/**
 * Minimal, dependency-free TOTP (RFC 6238) + base32 (RFC 4648) implementation
 * used by Google Authenticator / any standard authenticator app.
 *
 * Only `node:crypto` is used, so there is no Google OAuth/API involvement and
 * no extra package is added to the project. Verification happens exclusively on
 * the server; this module must never be imported into a client component.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const DEFAULT_DIGITS = 6;
const DEFAULT_PERIOD_SECONDS = 30;

/** Encodes an arbitrary buffer as unpadded base32 (authenticator secret format). */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    // Keep only the bits that still matter so the accumulator cannot overflow
    // the 32-bit bitwise window on long inputs.
    value &= (1 << bits) - 1;
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/** Decodes a base32 secret (case-insensitive, padding/whitespace tolerated). */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
    value &= (1 << bits) - 1;
  }

  return Buffer.from(bytes);
}

/** Generates a new 160-bit secret, base32-encoded for authenticator apps. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * Builds the `otpauth://` URI that authenticator apps understand. The issuer is
 * part of both the label and the query so the entry is grouped as "LINMAS Ciamis".
 */
export function buildOtpauthUri({
  secret,
  accountName,
  issuer = "LINMAS Ciamis",
}: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(DEFAULT_DIGITS),
    period: String(DEFAULT_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** RFC 4226 HOTP value for a given counter. */
function hotp(key: Buffer, counter: number, digits = DEFAULT_DIGITS): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac("sha1", key).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  return (binary % 10 ** digits).toString().padStart(digits, "0");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

/**
 * Verifies a 6-digit TOTP code against the base32 secret.
 *
 * `window` allows ±1 time step (30s) of clock drift between the server and the
 * phone, which is the common authenticator default. Every candidate is checked
 * with a constant-time comparison so timing cannot leak the correct code.
 */
export function verifyTotp(
  secret: string,
  token: string,
  { window = 1, period = DEFAULT_PERIOD_SECONDS, digits = DEFAULT_DIGITS } = {},
): boolean {
  const code = token.replace(/\D/g, "");
  if (code.length !== digits) return false;

  const key = base32Decode(secret);
  if (key.length === 0) return false;

  const counter = Math.floor(Date.now() / 1000 / period);
  let matched = false;
  for (let offset = -window; offset <= window; offset += 1) {
    if (safeEqual(hotp(key, counter + offset, digits), code)) matched = true;
  }
  return matched;
}

/** Returns the current 6-digit code — used by tests/tooling, never on the client. */
export function generateTotpToken(secret: string, at = Date.now()): string {
  const counter = Math.floor(at / 1000 / DEFAULT_PERIOD_SECONDS);
  return hotp(base32Decode(secret), counter);
}