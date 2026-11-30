import "server-only";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { openSecret } from "@/lib/secret-box";

/** Baris konfigurasi TTE tunggal (id = "global"). */
export async function getTteConfig() {
  return prisma.tteConfig.findUnique({ where: { id: "global" } });
}

/**
 * Menormalkan alamat gateway: hanya http/https, tanpa garis miring di akhir.
 * Nilai tanpa skema dianggap http (gateway TTE internal biasanya berjalan di
 * jaringan lokal tanpa TLS).
 */
export function normalizeTteServerUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  const withScheme = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  return withScheme.replace(/\/+$/, "");
}

export function isValidTteServerUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export type TteReadiness = {
  ready: boolean;
  missing: string[];
};

/**
 * Kelengkapan konfigurasi untuk menandatangani. Password hanya dianggap ada
 * bila nilai tersegel berhasil dibuka.
 */
export function tteReadiness(config: {
  enabled: boolean;
  serverUrl: string;
  nik: string;
  username: string;
  passwordSealed: string | null;
} | null): TteReadiness {
  if (!config) return { ready: false, missing: ["Konfigurasi TTE belum dibuat"] };
  const missing: string[] = [];
  if (!config.enabled) missing.push("TTE belum diaktifkan");
  if (!config.serverUrl.trim()) missing.push("Alamat server TTE");
  else if (!isValidTteServerUrl(normalizeTteServerUrl(config.serverUrl))) missing.push("Alamat server TTE tidak valid");
  if (!config.nik.trim()) missing.push("NIK penanda tangan");
  if (!config.username.trim()) missing.push("Username gateway");
  if (!openSecret(config.passwordSealed)) missing.push("Password gateway");
  return { ready: missing.length === 0, missing };
}

export type SignResult = {
  bytes: Uint8Array<ArrayBuffer>;
  certificateId: string | null;
};

type SignInput = {
  serverUrl: string;
  username: string;
  password: string;
  nik: string;
  passphrase: string;
  pdf: Uint8Array<ArrayBuffer>;
  filename: string;
};

const SIGN_TIMEOUT_MS = 90_000;

function extractServerError(status: number, contentType: string, body: Uint8Array): string {
  const text = Buffer.from(body).toString("utf8").slice(0, 2000);
  if (contentType.includes("json")) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const message = parsed.error ?? parsed.message ?? parsed.detail;
      if (typeof message === "string" && message.trim()) return message.trim();
      if (typeof parsed.error === "object" && parsed.error) {
        const nested = (parsed.error as Record<string, unknown>).message;
        if (typeof nested === "string" && nested.trim()) return nested.trim();
      }
    } catch {
      // jatuh ke pesan umum di bawah
    }
  }
  if (text && !text.startsWith("%PDF")) return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  return `Gateway TTE menolak permintaan (HTTP ${status}).`;
}

/**
 * Mengirim PDF ke gateway TTE (kompatibel dengan endpoint `/api/sign/pdf` yang
 * dipakai aplikasi Laravel: multipart berisi file, nik, passphrase, tampilan)
 * dan mengembalikan byte PDF yang sudah ditandatangani.
 *
 * Autentikasi memakai HTTP Basic dari username/password yang diisi manual pada
 * halaman Pengaturan → Konfigurasi TTE.
 */
export async function signPdfWithGateway(input: SignInput): Promise<SignResult> {
  const base = normalizeTteServerUrl(input.serverUrl);
  if (!isValidTteServerUrl(base)) throw new Error("Alamat server TTE tidak valid.");

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(input.pdf)], { type: "application/pdf" }), input.filename);
  form.append("nik", input.nik);
  form.append("passphrase", input.passphrase);
  form.append("tampilan", "INVISIBLE");

  let response: Response;
  try {
    response = await fetch(`${base}/api/sign/pdf`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${input.username}:${input.password}`).toString("base64")}`,
        Accept: "application/pdf, application/json",
      },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(SIGN_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "tidak diketahui";
    throw new Error(`Tidak dapat terhubung ke gateway TTE (${base}). Periksa alamat server dan jaringan. ${reason}`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  const buffer = new Uint8Array(await response.arrayBuffer());

  if (!response.ok) {
    throw new Error(extractServerError(response.status, contentType, buffer));
  }

  // Respons sukses harus berupa PDF; JSON (termasuk balasan error HTTP 200)
  // tidak boleh disimpan sebagai dokumen bertanda tangan.
  const looksLikePdf = buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
  if (!looksLikePdf) {
    throw new Error(extractServerError(response.status, contentType || "text/plain", buffer));
  }

  const certificateId = response.headers.get("x-certificate-id") ?? response.headers.get("x-signature-id") ?? null;

  return { bytes: buffer, certificateId };
}

/** Sidik jari SHA-256 dokumen bertanda tangan, disimpan untuk jejak audit. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}