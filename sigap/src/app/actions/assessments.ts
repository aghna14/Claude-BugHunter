"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";

const schema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  type: z.enum(["PENTEST", "VULNERABILITY_ASSESSMENT", "CODE_REVIEW"]),
  title: z.string().optional(),
  scope: z.string().optional(),
  assessorId: z.string().optional(),
});

export async function createAssessment(formData: FormData) {
  const user = await requireStaff();
  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/assessments?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;
  const app = await prisma.application.findUnique({ where: { id: data.applicationId }, include: { opd: true } });
  if (!app) redirect("/assessments?err=Aplikasi tidak ditemukan");

  const year = new Date().getFullYear();
  const seq = (await prisma.assessment.count()) + 1;
  const code = `ASM-${year}-${String(seq).padStart(4, "0")}`;

  const assessment = await prisma.assessment.create({
    data: {
      code,
      title: data.title?.trim() || `Asesmen Keamanan ${app.name}`,
      type: data.type,
      status: "ONGOING",
      scope: data.scope || `Pengujian keamanan aplikasi ${app.name} (${app.url ?? "tanpa URL"}).`,
      methodology: "OWASP Testing Guide v4.2, OWASP ASVS 4.0, dan PTES.",
      startedAt: new Date(),
      applicationId: app.id,
      assessorId: data.assessorId || user.id,
    },
  });

  await prisma.application.update({ where: { id: app.id }, data: { status: "REVIEW" } });

  await prisma.activityLog.create({
    data: {
      action: "Asesmen dimulai",
      detail: `${code} untuk ${app.name}`,
      userId: user.id,
      icon: "scan",
      entity: "assessment",
      entityId: assessment.id,
    },
  });

  revalidatePath("/assessments");
  revalidatePath(`/applications/${app.id}`);
  redirect(`/assessments/${assessment.id}?ok=Asesmen berhasil dibuat`);
}

export async function updateAssessment(formData: FormData) {
  const user = await requireStaff();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const riskScoreRaw = String(formData.get("riskScore") ?? "");
  const summary = String(formData.get("summary") ?? "").trim();

  if (!["PLANNING", "ONGOING", "COMPLETED"].includes(status)) {
    redirect(`/assessments/${id}?err=Status tidak valid`);
  }

  const assessment = await prisma.assessment.findUnique({ where: { id } });
  if (!assessment) redirect("/assessments?err=Asesmen tidak ditemukan");

  const riskScore = riskScoreRaw ? Math.max(0, Math.min(100, Number(riskScoreRaw))) : null;

  await prisma.assessment.update({
    where: { id },
    data: {
      status: status as never,
      riskScore: Number.isFinite(riskScore) ? riskScore : assessment.riskScore,
      summary: summary || assessment.summary,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: status === "COMPLETED" ? "Asesmen selesai" : "Asesmen diperbarui",
      detail: `${assessment.code} → ${status}`,
      userId: user.id,
      icon: "shield-check",
      entity: "assessment",
      entityId: id,
    },
  });

  revalidatePath(`/assessments/${id}`);
  revalidatePath("/assessments");
  redirect(`/assessments/${id}?ok=Asesmen diperbarui`);
}