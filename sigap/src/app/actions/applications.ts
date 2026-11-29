"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff, requireUser } from "@/lib/auth";

const createSchema = z.object({
  name: z.string().trim().min(3, "Nama aplikasi minimal 3 karakter"),
  description: z.string().optional(),
  url: z.string().optional(),
  repoUrl: z.string().optional(),
  type: z.enum(["WEBSITE", "APLIKASI_API", "MOBILE"]),
  environment: z.enum(["PRODUCTION", "STAGING", "DEVELOPMENT"]),
  techStack: z.string().optional(),
  dataClass: z.string().optional(),
  picName: z.string().optional(),
  picPhone: z.string().optional(),
  submissionNote: z.string().optional(),
  opdId: z.string().optional(),
});

async function notifyOpd(opdId: string, title: string, message: string, link: string, type = "info") {
  const users = await prisma.user.findMany({ where: { opdId, isActive: true } });
  if (!users.length) return;
  await prisma.notification.createMany({
    data: users.map((u) => ({ title, message, link, type, userId: u.id })),
  });
}

export async function createApplication(formData: FormData) {
  const user = await requireUser();
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/applications/new?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;
  const intent = String(formData.get("intent") ?? "submit");
  const opdId = user.role === "OPD" ? user.opdId : data.opdId || user.opdId;

  if (!opdId) {
    redirect(`/applications/new?err=${encodeURIComponent("Perangkat daerah wajib dipilih")}`);
  }

  const normalizedUrl = data.url?.trim()
    ? data.url.trim().startsWith("http")
      ? data.url.trim()
      : `https://${data.url.trim()}`
    : null;

  const duplicate = await prisma.application.findFirst({ where: { opdId, name: data.name } });
  if (duplicate) {
    redirect(`/applications/new?err=${encodeURIComponent("Aplikasi dengan nama tersebut sudah terdaftar pada OPD Anda")}`);
  }

  const app = await prisma.application.create({
    data: {
      name: data.name,
      description: data.description || null,
      url: normalizedUrl,
      repoUrl: data.repoUrl || null,
      type: data.type,
      environment: data.environment,
      techStack: data.techStack || null,
      dataClass: data.dataClass || "PUBLIK",
      picName: data.picName || null,
      picPhone: data.picPhone || null,
      submissionNote: data.submissionNote || null,
      opdId,
      createdById: user.id,
      status: intent === "draft" ? "DRAFT" : "SUBMITTED",
      submittedAt: intent === "draft" ? null : new Date(),
    },
    include: { opd: true },
  });

  await prisma.activityLog.create({
    data: {
      action: intent === "draft" ? "Draf aplikasi dibuat" : "Pengajuan aplikasi baru",
      detail: `${app.name} — ${app.opd.name}`,
      userId: user.id,
      icon: "file-plus",
      entity: "application",
      entityId: app.id,
    },
  });

  if (intent !== "draft") {
    const staff = await prisma.user.findMany({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true } });
    if (staff.length) {
      await prisma.notification.createMany({
        data: staff.map((s) => ({
          title: "Pengajuan aplikasi baru",
          message: `${app.opd.name} mengajukan ${app.name} untuk asesmen keamanan.`,
          type: "info",
          link: `/submissions`,
          userId: s.id,
        })),
      });
    }
  }

  revalidatePath("/applications");
  revalidatePath("/submissions");
  revalidatePath("/");
  redirect(`/applications/${app.id}?ok=${encodeURIComponent(intent === "draft" ? "Draf aplikasi disimpan" : "Pengajuan berhasil dikirim")}`);
}

export async function submitApplication(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app) redirect("/applications?err=Aplikasi tidak ditemukan");
  if (user.role === "OPD" && app.opdId !== user.opdId) redirect("/applications?err=Anda tidak memiliki akses");

  await prisma.application.update({
    where: { id },
    data: { status: "SUBMITTED", submittedAt: new Date(), reviewNote: null },
  });

  await prisma.activityLog.create({
    data: {
      action: "Pengajuan dikirim",
      detail: `${app.name} diajukan untuk asesmen`,
      userId: user.id,
      icon: "file-plus",
      entity: "application",
      entityId: id,
    },
  });

  const staff = await prisma.user.findMany({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true } });
  if (staff.length) {
    await prisma.notification.createMany({
      data: staff.map((s) => ({
        title: "Pengajuan aplikasi baru",
        message: `${app.name} menunggu review keamanan.`,
        type: "info",
        link: "/submissions",
        userId: s.id,
      })),
    });
  }

  revalidatePath(`/applications/${id}`);
  revalidatePath("/submissions");
  revalidatePath("/");
  redirect(`/applications/${id}?ok=Pengajuan berhasil dikirim`);
}

export async function reviewApplication(formData: FormData) {
  const user = await requireStaff();
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  const app = await prisma.application.findUnique({ where: { id } });
  if (!app) redirect("/submissions?err=Aplikasi tidak ditemukan");

  if ((action === "revision" || action === "reject") && !note) {
    redirect(`/applications/${id}?err=Catatan review wajib diisi untuk keputusan ini`);
  }

  const statusMap: Record<string, "REVIEW" | "REVISION" | "APPROVED" | "REJECTED"> = {
    review: "REVIEW",
    revision: "REVISION",
    approve: "APPROVED",
    reject: "REJECTED",
  };
  const status = statusMap[action];
  if (!status) redirect(`/applications/${id}?err=Aksi review tidak valid`);

  await prisma.application.update({
    where: { id },
    data: {
      status,
      reviewNote: note || (status === "APPROVED" ? "Aplikasi lulus asesmen keamanan." : null),
      reviewerId: user.id,
      reviewedAt: new Date(),
    },
  });

  const labels: Record<string, string> = {
    review: "sedang ditinjau",
    revision: "memerlukan perbaikan",
    approve: "disetujui",
    reject: "ditolak",
  };

  await prisma.activityLog.create({
    data: {
      action: "Review aplikasi",
      detail: `${app.name} ${labels[action]} oleh ${user.name}`,
      userId: user.id,
      icon: action === "approve" ? "check-circle" : action === "reject" ? "x-circle" : "refresh",
      entity: "application",
      entityId: id,
    },
  });

  await notifyOpd(
    app.opdId,
    `Pengajuan ${app.name} ${labels[action]}`,
    note || `Status pengajuan aplikasi Anda kini: ${labels[action]}.`,
    `/applications/${id}`,
    action === "approve" ? "success" : action === "reject" ? "critical" : "warning",
  );

  revalidatePath(`/applications/${id}`);
  revalidatePath("/submissions");
  revalidatePath("/applications");
  revalidatePath("/");
  redirect(`/applications/${id}?ok=Review tersimpan`);
}

export async function deleteApplication(formData: FormData) {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/applications?err=Anda tidak memiliki izin");
  const id = String(formData.get("id") ?? "");
  const app = await prisma.application.findUnique({ where: { id } });
  if (!app) redirect("/applications?err=Aplikasi tidak ditemukan");

  await prisma.application.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Aplikasi dihapus",
      detail: app.name,
      userId: user.id,
      icon: "trash",
      entity: "application",
      entityId: id,
    },
  });
  revalidatePath("/applications");
  revalidatePath("/");
  redirect("/applications?ok=Aplikasi berhasil dihapus");
}