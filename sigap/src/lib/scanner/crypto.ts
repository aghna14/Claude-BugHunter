import "server-only";

import crypto from "node:crypto";
import { getSessionSecret } from "@/lib/session";

/**
 * Encrypts the optional authenticated-replay identities before they are stored in
 * ScanJob.options. Session cookies are bearer credentials: keeping them in plain
 * text in the database (or in scan logs) would let anyone with DB read access
 * impersonate the two test accounts.
 *
 * AES-256-GCM with a key derived from SESSION_SECRET. Rotating SESSION_SECRET
 * invalidates previously stored scan options, which is the correct behaviour.
 */
function key(): Buffer {
  return crypto
    .createHash("sha256")
    .update(Buffer.from(getSessionSecret()))
    .update("linmas-scan-identity-v1")
    .digest();
}

export function encryptJson(value: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const enc = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptJson<T>(blob: string | null | undefined): T | null {
  if (!blob) return null;
  const parts = blob.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const data = Buffer.from(parts[3], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(plain.toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** Redact a secret for logs/evidence: keep a short prefix/suffix only. */
export function redactValue(value: string): string {
  const v = value.trim();
  if (v.length <= 10) return "****";
  return `${v.slice(0, 4)}…${v.slice(-4)}`;
}