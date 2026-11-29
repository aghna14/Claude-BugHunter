"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff, requireUser } from "@/lib/auth";
import { SLA_DAYS } from "@/lib/constants";

const createSchema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  title: z.string().trim().min(5, "Judul minimal 5 karakter"),
  category: z.string().trim().min(1, "Kategori wajib dipilih"),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]),
  cvss: z.string().optional(),
  surface: z.string().optional(),
  description: z.string().optional(),
  impact: z.string().optional(),
  evidence: z.string().optional(),
  remediation: z.string().optional(),
  tags: z.string().optional(),
});

export async function createVulnerability(formData: FormData) {
  const user = await requireStaff();
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/vulnerabilities?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;
  const app = await prisma.application.findUnique({ where: { id: data.applicationId }, include: { opd: true } });
  if (!app) redirect(`/vulnerabilities?err=Aplikasi tidak ditemukan`);

  const year = new Date().getFullYear();
  const code = `VULN-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
  const cvss = data.cvss && data.cvss.trim() !== "" ? Number(data.cvss) : null;

  const vuln = await prisma.vulnerability.create({
    data: {
      code,
      title: data.title,
      category: data.category,
      severity: data.severity,
      cvss: Number.isFinite(cvss) ? cvss : null,
      surface: data.surface || `${app.url ?? "aplikasi"}`,
      description: data.description || null,
      impact: data.impact || null,
      evidence: data.evidence || null,
      remediation: data.remediation || null,
      tags: data.tags || null,
      applicationId: app.id,
      assigneeId: user.id,
      publishedAt: new Date(),
      dueDate: new Date(Date.now() + (SLA_DAYS[data.severity] ?? 30) * 86400000),
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Kerentanan dicatat",
      detail: `${data.title} pada ${app.name}`,
      userId: user.id,
      icon: "alert-triangle",
      entity: "vulnerability",
      entityId: vuln.id,
    },
  });

  const opdUsers = await prisma.user.findMany({ where: { opdId: app.opdId, isActive: true } });
  if (opdUsers.length) {
    await prisma.notification.createMany({
      data: opdUsers.map((u) => ({
        title: "Temuan keamanan baru",
        message: `${data.title} ditemukan pada aplikasi ${app.name}.`,
        type: data.severity === "CRITICAL" ? "critical" : "warning",
        link: `/vulnerabilities/${vuln.id}`,
        userId: u.id,
      })),
    });
  }

  revalidatePath("/vulnerabilities");
  revalidatePath("/");
  redirect(`/vulnerabilities/${vuln.id}?ok=Temuan berhasil dicatat`);
}

export async function updateVulnerabilityStatus(formData: FormData) {
  const user = await requireStaff();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const redirectTo = String(formData.get("redirectTo") ?? `/vulnerabilities/${id}`);

  if (!id || !["NEW", "TRIAGE", "IN_PROGRESS", "REMEDIATED", "VERIFIED", "CLOSED", "ACCEPTED"].includes(status)) {
    redirect(`${redirectTo}?err=Status tidak valid`);
  }

  const vuln = await prisma.vulnerability.findUnique({ where: { id } });
  if (!vuln) redirect(`/vulnerabilities?err=Temuan tidak ditemukan`);

  await prisma.vulnerability.update({
    where: { id },
    data: {
      status: status as never,
      remediatedAt: ["REMEDIATED", "VERIFIED", "CLOSED"].includes(status) ? vuln.remediatedAt ?? new Date() : vuln.remediatedAt,
      verifiedAt: ["VERIFIED", "CLOSED"].includes(status) ? new Date() : vuln.verifiedAt,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Status temuan diperbarui",
      detail: `${vuln.code} → ${status}`,
      userId: user.id,
      icon: "refresh",
      entity: "vulnerability",
      entityId: id,
    },
  });

  revalidatePath(`/vulnerabilities/${id}`);
  revalidatePath("/vulnerabilities");
  revalidatePath("/");
  redirect(`${redirectTo}?ok=Status temuan diperbarui`);
}

export async function deleteVulnerability(formData: FormData) {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/vulnerabilities?err=Anda tidak memiliki izin");

  const id = String(formData.get("id") ?? "");
  const vuln = await prisma.vulnerability.findUnique({ where: { id } });
  if (!vuln) redirect("/vulnerabilities?err=Temuan tidak ditemukan");

  await prisma.vulnerability.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Kerentanan dihapus",
      detail: `${vuln.code} — ${vuln.title}`,
      userId: user.id,
      icon: "trash",
      entity: "vulnerability",
      entityId: id,
    },
  });
  revalidatePath("/vulnerabilities");
  revalidatePath("/");
  redirect("/vulnerabilities?ok=Temuan berhasil dihapus");
}