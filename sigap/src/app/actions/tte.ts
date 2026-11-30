"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff, requireSuperAdmin } from "@/lib/auth";
import { sealSecret, openSecret } from "@/lib/secret-box";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import {
  getTteConfig,
  isValidTteServerUrl,
  normalizeTteServerUrl,
  signPdfWithGateway,
  sha256Hex,
  tteReadiness,
} from "@/lib/tte";

const MAX_SIGNER_IMAGE_BYTES = 512 * 1024;

const configSchema = z.object({
  providerName: z.string().trim().max(120, "Nama penyelenggara maksimal 120 karakter").optional(),
  serverUrl: z.string().trim().max(300, "Alamat server terlalu panjang").optional(),
  nik: z.string().trim().max(32, "NIK maksimal 32 karakter").optional(),
  username: z.string().trim().max(120, "Username maksimal 120 karakter").optional(),
  password: z.string().max(200, "Password maksimal 200 karakter").optional(),
  signerName: z.string().trim().max(120, "Nama penanda tangan maksimal 120 karakter").optional(),
  signerPosition: z.string().trim().max(120, "Jabatan maksimal 120 karakter").optional(),
  signerInstitution: z.string().trim().max(160, "Nama instansi maksimal 160 karakter").optional(),
});

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failTo(path: string, message: string): never {
  redirect(`${path}?err=${encodeURIComponent(message)}`);
}

async function readSignerImage(formData: FormData): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string } | null> {
  const file = formData.get("signerImage");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file)) return null;
  const upload = file as File;
  if (!upload.size) return null;
  if (upload.size > MAX_SIGNER_IMAGE_BYTES) {
    failTo("/settings/tte", "Gambar tanda tangan maksimal 512 KB.");
  }
  const raw = new Uint8Array(await upload.arrayBuffer());
  let mime = "";
  try {
    const meta = await sharp(Buffer.from(raw)).metadata();
    if (meta.format === "png") mime = "image/png";
    else if (meta.format === "jpeg") mime = "image/jpeg";
    else failTo("/settings/tte", "Gambar tanda tangan harus berformat PNG atau JPEG.");
  } catch {
    failTo("/settings/tte", "Berkas gambar tanda tangan tidak dapat dibaca.");
  }
  return { bytes: raw, mime };
}

/** Simpan konfigurasi TTE (Super Admin). Password dikosongkan = tidak berubah. */
export async function updateTteConfig(formData: FormData) {
  const user = await requireSuperAdmin();

  const parsed = configSchema.safeParse({
    providerName: text(formData, "providerName"),
    serverUrl: text(formData, "serverUrl"),
    nik: text(formData, "nik"),
    username: text(formData, "username"),
    password: text(formData, "password"),
    signerName: text(formData, "signerName"),
    signerPosition: text(formData, "signerPosition"),
    signerInstitution: text(formData, "signerInstitution"),
  });
  if (!parsed.success) {
    failTo("/settings/tte", parsed.error.issues[0]?.message ?? "Konfigurasi tidak valid.");
  }

  const data = parsed.data;
  const serverUrl = data.serverUrl ? normalizeTteServerUrl(data.serverUrl) : "";
  if (serverUrl && !isValidTteServerUrl(serverUrl)) {
    failTo("/settings/tte", "Alamat server TTE harus berupa URL http atau https yang valid.");
  }

  const enabled = formData.get("enabled") === "on";
  const existing = await getTteConfig();
  const passwordSealed = data.password ? sealSecret(data.password) : (existing?.passwordSealed ?? null);

  if (enabled && !serverUrl) failTo("/settings/tte", "Alamat server TTE wajib diisi sebelum TTE diaktifkan.");
  if (enabled && !data.nik) failTo("/settings/tte", "NIK penanda tangan wajib diisi sebelum TTE diaktifkan.");
  if (enabled && !data.username) failTo("/settings/tte", "Username gateway wajib diisi sebelum TTE diaktifkan.");
  if (enabled && !openSecret(passwordSealed)) {
    failTo("/settings/tte", "Password gateway wajib diisi sebelum TTE diaktifkan.");
  }

  const uploaded = await readSignerImage(formData);
  const removeImage = formData.get("removeSignerImage") === "on";

  const payload = {
    enabled,
    providerName: data.providerName || "Penyelenggara Sertifikat Elektronik",
    serverUrl,
    nik: data.nik ?? "",
    username: data.username ?? "",
    passwordSealed,
    signerName: data.signerName ?? "",
    signerPosition: data.signerPosition || "Kepala Dinas",
    signerInstitution: data.signerInstitution || "Dinas Komunikasi dan Informatika Kabupaten Ciamis",
    updatedById: user.id,
    updatedByName: user.name,
  };

  await prisma.tteConfig.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      ...payload,
      signerImage: uploaded ? uploaded.bytes : null,
      signerImageMime: uploaded ? uploaded.mime : null,
    },
    update: {
      ...payload,
      ...(uploaded
        ? { signerImage: uploaded.bytes, signerImageMime: uploaded.mime }
        : removeImage
          ? { signerImage: null, signerImageMime: null }
          : {}),
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Konfigurasi TTE diperbarui",
      detail:
        `status=${enabled ? "aktif" : "nonaktif"}, server=${serverUrl || "—"}, ` +
        `penanda=${payload.signerName || "—"}, gambar=${uploaded ? "diperbarui" : removeImage ? "dihapus" : "tetap"}`,
      userId: user.id,
      icon: "key",
      entity: "settings",
      entityId: "tte",
    },
  });

  revalidatePath("/settings/tte");
  revalidatePath("/settings");
  redirect(`/settings/tte?ok=${encodeURIComponent("Konfigurasi TTE berhasil disimpan")}`);
}

/**
 * Tandatangani dokumen sertifikat lewat gateway TTE. PDF dibuat ulang tepat
 * sebelum ditandatangani agar byte yang ditandatangani identik dengan dokumen
 * yang sedang ditampilkan.
 */
export async function signCertificate(formData: FormData) {
  const user = await requireStaff();
  const id = text(formData, "id");
  const passphrase = text(formData, "passphrase");
  const back = `/certificates/${id}`;

  if (!canManage(user.role)) failTo(back, "Hanya administrator yang dapat menandatangani sertifikat.");
  if (!id) failTo("/certificates", "Sertifikat tidak ditemukan.");
  if (!passphrase) failTo(back, "Passphrase TTE wajib diisi.");

  const cert = await prisma.certificate.findUnique({
    where: { id },
    include: { application: { include: { opd: true } }, issuedBy: true },
  });
  if (!cert) failTo("/certificates", "Sertifikat tidak ditemukan.");

  const config = await getTteConfig();
  const readiness = tteReadiness(config);
  if (!config || !readiness.ready) {
    failTo(back, `Konfigurasi TTE belum lengkap: ${readiness.missing.join(", ")}.`);
  }

  const password = openSecret(config.passwordSealed);
  if (!password) failTo("/settings/tte", "Password gateway TTE tidak dapat dibaca. Simpan ulang konfigurasinya.");

  let signedBytes: Uint8Array<ArrayBuffer>;
  let certificateId: string | null = null;
  try {
    const { buffer, filename } = await buildCertificatePdf(cert);
    const result = await signPdfWithGateway({
      serverUrl: config.serverUrl,
      username: config.username,
      password,
      nik: config.nik,
      passphrase,
      pdf: buffer,
      filename,
    });
    signedBytes = result.bytes;
    certificateId = result.certificateId;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Proses tanda tangan elektronik gagal.";
    failTo(back, message);
  }

  const documentHash = sha256Hex(signedBytes);
  const signerName = config.signerName.trim() || user.name;
  const fileName = `sertifikat-${cert.code}-tte.pdf`;

  await prisma.certificate.update({
    where: { id: cert.id },
    data: {
      tteSignedAt: new Date(),
      tteProvider: config.providerName,
      tteCertificateId: certificateId,
      tteDocumentHash: `SHA256:${documentHash}`,
      tteSignerName: signerName,
      tteSignedById: user.id,
      tteSignedByName: user.name,
      tteFileData: signedBytes,
      tteFileName: fileName,
      tteFileSize: signedBytes.byteLength,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Sertifikat ditandatangani secara elektronik",
      detail: `${cert.code} — ${cert.application.name} (${config.providerName})`,
      userId: user.id,
      icon: "shield-check",
      entity: "certificate",
      entityId: cert.id,
    },
  });

  const opdUsers = await prisma.user.findMany({ where: { opdId: cert.application.opdId, isActive: true } });
  if (opdUsers.length) {
    await prisma.notification.createMany({
      data: opdUsers.map((u) => ({
        title: "Sertifikat ditandatangani elektronik",
        message: `Dokumen sertifikat ${cert.code} sudah ditandatangani secara elektronik dan siap diunduh.`,
        type: "success",
        link: `/certificates/${cert.id}`,
        userId: u.id,
      })),
    });
  }

  revalidatePath(`/certificates/${cert.id}`);
  revalidatePath("/certificates");
  revalidatePath(`/verify/${cert.code}`);
  redirect(`${back}?ok=${encodeURIComponent("Dokumen berhasil ditandatangani secara elektronik")}`);
}