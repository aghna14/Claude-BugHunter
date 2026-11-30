import "server-only";

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * Logo Kabupaten Ciamis untuk dokumen sertifikat (public/ciamis.png). Gambar
 * dipangkas dari padding transparannya lalu dijadikan data URL — @react-pdf/renderer
 * hanya menerima sumber gambar inline saat dipanggil dari server.
 *
 * Hasil di-cache berdasarkan mtime/ukuran file, jadi mengganti
 * `public/ciamis.png` langsung terpakai tanpa restart.
 */
let cache: { key: string; url: string } | null = null;

export async function getCertificateLogoDataUrl(): Promise<string> {
  const file = path.join(process.cwd(), "public", "ciamis.png");
  const { mtimeMs, size } = await stat(file);
  const key = `${mtimeMs}:${size}`;
  if (cache?.key === key) return cache.url;

  const trimmed = await sharp(await readFile(file)).trim({ threshold: 10 }).png().toBuffer();
  const url = `data:image/png;base64,${trimmed.toString("base64")}`;
  cache = { key, url };
  return url;
}