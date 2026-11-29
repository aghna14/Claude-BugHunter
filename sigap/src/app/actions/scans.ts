"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff } from "@/lib/auth";

const createSchema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  profile: z.enum(["PASSIVE", "STANDARD", "DEEP"]).default("STANDARD"),
  target: z.string().optional(),
  consent: z.string().optional(),
});

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url;
  } catch {
    return null;
  }
}

async function uniqueScanCode(year: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `SCAN-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.scanJob.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `SCAN-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export async function createScanJob(formData: FormData) {
  const user = await requireStaff();
  const back = String(formData.get("back") ?? "/scans");
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`${back}?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  if (!data.consent) {
    redirect(`${back}?err=${encodeURIComponent("Konfirmasi otorisasi pengujian wajib dicentang.")}`);
  }

  const app = await prisma.application.findUnique({ where: { id: data.applicationId }, include: { opd: true } });
  if (!app) redirect(`${back}?err=Aplikasi tidak ditemukan`);

  const target = (data.target?.trim() || app.url || "").trim();
  if (!target) {
    redirect(`${back}?err=${encodeURIComponent("Aplikasi belum memiliki URL. Isi URL target secara manual.")}`);
  }
  const url = parseHttpUrl(target);
  if (!url) {
    redirect(`${back}?err=${encodeURIComponent("URL target tidak valid (harus http/https).")}`);
  }

  const year = new Date().getFullYear();
  const code = await uniqueScanCode(year);

  const job = await prisma.scanJob.create({
    data: {
      code,
      status: "QUEUED",
      profile: data.profile,
      target: url.toString(),
      engine: data.profile === "DEEP" ? "builtin+claude-bughunter" : "builtin",
      options: JSON.stringify({ profile: data.profile, consentBy: user.id }),
      consentedAt: new Date(),
      applicationId: app.id,
      triggeredById: user.id,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Pemindaian keamanan dijadwalkan",
      detail: `${code} · ${app.name} · profil ${data.profile}`,
      userId: user.id,
      icon: "scan",
      entity: "scan",
      entityId: job.id,
    },
  });

  revalidatePath("/scans");
  revalidatePath(`/applications/${app.id}`);
  redirect(`/scans/${job.id}?ok=Pemindaian dijadwalkan`);
}

export async function deleteScanJob(formData: FormData) {
  const user = await requireStaff();
  if (!canManage(user.role)) redirect("/scans?err=Hanya administrator yang dapat menghapus riwayat pemindaian");

  const id = String(formData.get("id") ?? "");
  const job = await prisma.scanJob.findUnique({ where: { id }, select: { id: true, code: true, findingsCount: true } });
  if (!job) redirect("/scans?err=Pemindaian tidak ditemukan");

  await prisma.scanJob.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Riwayat pemindaian dihapus",
      detail: `${job.code} (${job.findingsCount} temuan tetap tersimpan)`,
      userId: user.id,
      icon: "trash",
      entity: "scan",
      entityId: id,
    },
  });

  revalidatePath("/scans");
  redirect("/scans?ok=Riwayat pemindaian dihapus. Temuan yang sudah tercatat tetap tersimpan.");
}

export async function requeueScanJob(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") ?? "");
  const job = await prisma.scanJob.findUnique({ where: { id } });
  if (!job) redirect("/scans?err=Pemindaian tidak ditemukan");
  if (job.status === "RUNNING") redirect(`/scans/${id}?err=Pemindaian masih berjalan`);

  await prisma.scanJob.update({
    where: { id },
    data: { status: "QUEUED", error: null, log: "", findingsCount: 0, summary: null, startedAt: null, finishedAt: null, durationMs: null },
  });
  revalidatePath(`/scans/${id}`);
  redirect(`/scans/${id}?ok=Pemindaian diantrekan ulang`);
}