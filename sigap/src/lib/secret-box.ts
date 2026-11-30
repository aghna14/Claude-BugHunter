import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getSessionSecret } from "@/lib/session";

/**
 * Penyegel rahasia (mis. password gateway TTE) sebelum disimpan di database.
 *
 * Format tersimpan: `v1.<iv>.<tag>.<ciphertext>` — semuanya base64url. Kunci
 * diturunkan dari SESSION_SECRET sehingga tidak ada kunci tambahan yang perlu
 * dikelola; mengganti SESSION_SECRET otomatis membuat rahasia lama tidak bisa
 * dibuka lagi (nilai akan diminta ulang di halaman pengaturan).
 */
const CONTEXT = "linmas:secret-box:v1";

function key(): Buffer {
  return createHash("sha256").update(getSessionSecret()).update(CONTEXT).digest();
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Mengembalikan string kosong bila nilai tidak ada atau tidak bisa dibuka. */
export function openSecret(sealed: string | null | undefined): string {
  if (!sealed) return "";
  const parts = sealed.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return "";
  try {
    const [, iv, tag, ciphertext] = parts;
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}