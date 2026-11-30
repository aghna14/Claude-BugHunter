"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff, requireUser } from "@/lib/auth";
import { SLA_DAYS } from "@/lib/constants";
import { recountExternalScan } from "@/lib/external-scan-sync";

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

const dispositionSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["SUPPRESS", "ACCEPT", "SEVERITY", "CLEAR"]),
  severity: z.string().optional(),
  note: z.string().max(1000).optional(),
});

type SeverityValue = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
const SEVERITY_VALUES = new Set<SeverityValue>(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]);

/**
 * Record how a finding should be treated from now on: a false positive
 * (SUPPRESS), accepted risk (ACCEPT), a severity override (SEVERITY), or clear
 * the rule (CLEAR). The rule is keyed by the finding fingerprint so the scanner
 * applies it to every future scan of the same application.
 */
export async function setFindingDisposition(formData: FormData) {
  const user = await requireStaff();
  const fallbackId = String(formData.get("id") ?? "");
  const parsed = dispositionSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/vulnerabilities/${fallbackId}?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }

  const { id, action, note } = parsed.data;
  const rawSeverity = (parsed.data.severity ?? "").trim().toUpperCase();
  if (rawSeverity && !SEVERITY_VALUES.has(rawSeverity as SeverityValue)) {
    redirect(`/vulnerabilities/${id}?err=Severity tidak valid`);
  }
  const severity = rawSeverity ? (rawSeverity as SeverityValue) : null;

  const vuln = await prisma.vulnerability.findUnique({ where: { id } });
  if (!vuln) redirect("/vulnerabilities?err=Temuan tidak ditemukan");

  // Manual findings have no scanner fingerprint; the id keeps the rule stable
  // without ever matching a scanner-produced finding.
  const fingerprint = (vuln.fingerprint ?? `manual:${vuln.id}`).toLowerCase();
  const key = { applicationId: vuln.applicationId, fingerprint };
  const trimmedNote = note?.trim() || null;

  if (action === "CLEAR") {
    await prisma.findingRule.deleteMany({ where: key });
  } else {
    if (action === "SEVERITY" && !severity) {
      redirect(`/vulnerabilities/${id}?err=Pilih severity untuk override`);
    }
    await prisma.findingRule.upsert({
      where: { applicationId_fingerprint: key },
      create: {
        ...key,
        title: vuln.title,
        action,
        severityOverride: action === "SEVERITY" ? severity : null,
        note: trimmedNote,
        createdById: user.id,
        createdByName: user.name,
      },
      update: {
        title: vuln.title,
        action,
        severityOverride: action === "SEVERITY" ? severity : null,
        note: trimmedNote,
        createdById: user.id,
        createdByName: user.name,
      },
    });

    if (action === "SUPPRESS") {
      await prisma.vulnerability.update({ where: { id }, data: { status: "CLOSED" } });
    } else if (action === "ACCEPT") {
      await prisma.vulnerability.update({ where: { id }, data: { status: "ACCEPTED" } });
    } else if (action === "SEVERITY" && severity) {
      await prisma.vulnerability.update({
        where: { id },
        data: {
          severity,
          dueDate: new Date(Date.now() + (SLA_DAYS[severity] ?? 30) * 86400000),
        },
      });
      // Keep the imported report's severity summary in sync with the finding.
      await recountExternalScan(vuln.externalScanId);
    }
  }

  await prisma.activityLog.create({
    data: {
      action: "Disposisi temuan diperbarui",
      detail: `${vuln.code} → ${action}${severity && action === "SEVERITY" ? ` (${severity})` : ""}${trimmedNote ? ` — ${trimmedNote}` : ""}`,
      userId: user.id,
      icon: "shield",
      entity: "vulnerability",
      entityId: id,
    },
  });

  revalidatePath(`/vulnerabilities/${id}`);
  revalidatePath("/vulnerabilities");
  revalidatePath("/settings/scanner");
  revalidatePath("/external-scans");
  revalidatePath("/");
  redirect(`/vulnerabilities/${id}?ok=Disposisi temuan disimpan`);
}

/** Remove a disposition/tuning rule so the finding is handled normally again. */
export async function deleteFindingRule(formData: FormData) {
  const user = await requireStaff();
  const id = String(formData.get("id") ?? "");
  const rule = await prisma.findingRule.findUnique({ where: { id } });
  if (!rule) redirect("/settings/scanner?err=Aturan tidak ditemukan");

  await prisma.findingRule.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Aturan temuan dihapus",
      detail: `${rule.fingerprint} (${rule.action})`,
      userId: user.id,
      icon: "trash",
      entity: "finding-rule",
      entityId: id,
    },
  });

  revalidatePath("/settings/scanner");
  redirect("/settings/scanner?ok=Aturan temuan dihapus");
}

export async function deleteVulnerability(formData: FormData) {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/vulnerabilities?err=Anda tidak memiliki izin");

  const id = String(formData.get("id") ?? "");
  const vuln = await prisma.vulnerability.findUnique({ where: { id } });
  if (!vuln) redirect("/vulnerabilities?err=Temuan tidak ditemukan");

  await prisma.vulnerability.delete({ where: { id } });
  await recountExternalScan(vuln.externalScanId);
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
  revalidatePath("/external-scans");
  revalidatePath("/");
  redirect("/vulnerabilities?ok=Temuan berhasil dihapus");
}