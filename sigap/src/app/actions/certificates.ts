"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff } from "@/lib/auth";

export async function issueCertificate(formData: FormData) {
  const user = await requireStaff();
  const applicationId = String(formData.get("applicationId") ?? "");

  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { opd: true, certificate: true },
  });
  if (!app) redirect("/applications?err=Aplikasi tidak ditemukan");
  if (app.certificate && app.certificate.status === "ACTIVE") {
    redirect(`/applications/${applicationId}?err=Aplikasi sudah memiliki sertifikat aktif`);
  }

  const year = new Date().getFullYear();
  const seq = (await prisma.certificate.count()) + 1;
  const code = `LINMAS-${year}-${String(seq).padStart(4, "0")}`;
  const watermarkKey = `linmas_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;
  const expiresAt = new Date(Date.now() + 365 * 86400000);

  const cert = await prisma.certificate.create({
    data: {
      code,
      watermarkKey,
      status: "ACTIVE",
      issuedAt: new Date(),
      expiresAt,
      applicationId,
      issuedById: user.id,
      notes: "Sertifikat keamanan diterbitkan setelah aplikasi lulus asesmen keamanan Diskominfo Kabupaten Ciamis.",
    },
  });

  await prisma.application.update({
    where: { id: applicationId },
    data: { status: "CERTIFIED", certifiedAt: new Date() },
  });

  await prisma.activityLog.create({
    data: {
      action: "Sertifikat diterbitkan",
      detail: `${code} untuk ${app.name}`,
      userId: user.id,
      icon: "award",
      entity: "certificate",
      entityId: cert.id,
    },
  });

  const opdUsers = await prisma.user.findMany({ where: { opdId: app.opdId, isActive: true } });
  if (opdUsers.length) {
    await prisma.notification.createMany({
      data: opdUsers.map((u) => ({
        title: "Sertifikat keamanan diterbitkan",
        message: `${app.name} telah tersertifikasi. Unduh watermark untuk dipasang di website Anda.`,
        type: "success",
        link: `/certificates/${cert.id}`,
        userId: u.id,
      })),
    });
  }

  revalidatePath("/certificates");
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applications");
  revalidatePath("/");
  redirect(`/certificates/${cert.id}?ok=Sertifikat berhasil diterbitkan`);
}

export async function revokeCertificate(formData: FormData) {
  const user = await requireStaff();
  if (!canManage(user.role)) redirect("/certificates?err=Hanya administrator yang dapat mencabut sertifikat");

  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const cert = await prisma.certificate.findUnique({ where: { id }, include: { application: true } });
  if (!cert) redirect("/certificates?err=Sertifikat tidak ditemukan");

  await prisma.certificate.update({
    where: { id },
    data: { status: "REVOKED", notes: reason || "Sertifikat dicabut oleh Diskominfo." },
  });
  await prisma.application.update({ where: { id: cert.applicationId }, data: { status: "SUSPENDED" } });

  await prisma.activityLog.create({
    data: {
      action: "Sertifikat dicabut",
      detail: `${cert.code} — ${cert.application.name}`,
      userId: user.id,
      icon: "x-circle",
      entity: "certificate",
      entityId: id,
    },
  });

  revalidatePath(`/certificates/${id}`);
  revalidatePath("/certificates");
  redirect(`/certificates/${id}?ok=Sertifikat berhasil dicabut`);
}