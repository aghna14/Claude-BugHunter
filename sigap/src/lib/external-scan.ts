import { EXTERNAL_SCAN_MAX_BYTES } from "@/lib/constants";

/**
 * Allowed external scan attachment types. `magic` is an optional leading-byte
 * signature we verify so a renamed executable cannot masquerade as a report.
 */
export const EXTERNAL_SCAN_FILE_SPECS: Record<string, { mime: string; label: string; magic?: number[] }> = {
  pdf: { mime: "application/pdf", label: "PDF", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  html: { mime: "text/html", label: "HTML" },
  htm: { mime: "text/html", label: "HTML" },
  xml: { mime: "application/xml", label: "XML" },
  nessus: { mime: "application/xml", label: "Tenable Nessus" },
  json: { mime: "application/json", label: "JSON" },
  csv: { mime: "text/csv", label: "CSV" },
  txt: { mime: "text/plain", label: "Teks" },
  zip: { mime: "application/zip", label: "ZIP", magic: [0x50, 0x4b] }, // PK
};

export function externalScanExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

/** Strips any path components and control characters from a user-supplied name. */
export function safeExternalFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const cleaned = base.replace(/[\u0000-\u001f\u007f"]/g, "_").trim();
  return (cleaned || "laporan").slice(0, 180);
}

export type ExternalFileValidation =
  | { ok: true; ext: string; mime: string; label: string }
  | { ok: false; error: string };

export function validateExternalFile(input: {
  name: string;
  size: number;
  head: Uint8Array;
}): ExternalFileValidation {
  const { name, size, head } = input;
  if (!name.trim()) return { ok: false, error: "Nama berkas tidak valid." };
  if (size <= 0) return { ok: false, error: "Berkas kosong." };
  if (size > EXTERNAL_SCAN_MAX_BYTES) {
    return {
      ok: false,
      error: `Ukuran berkas melebihi batas ${(EXTERNAL_SCAN_MAX_BYTES / 1024 / 1024).toFixed(0)} MB.`,
    };
  }
  const ext = externalScanExtension(name);
  const spec = EXTERNAL_SCAN_FILE_SPECS[ext];
  if (!spec) {
    return {
      ok: false,
      error: `Jenis berkas .${ext || "?"} tidak didukung. Gunakan: ${Object.keys(EXTERNAL_SCAN_FILE_SPECS)
        .map((e) => `.${e}`)
        .join(", ")}.`,
    };
  }
  if (spec.magic && spec.magic.length) {
    const matches = spec.magic.every((byte, i) => head[i] === byte);
    if (!matches) {
      return { ok: false, error: `Isi berkas tidak cocok dengan ekstensi .${ext}.` };
    }
  }
  return { ok: true, ext, mime: spec.mime, label: spec.label };
}