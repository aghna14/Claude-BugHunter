"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff } from "@/lib/auth";
import { EXTERNAL_SCAN_TOOL_META, SLA_DAYS, SEVERITY_META } from "@/lib/constants";
import { validateExternalFile, safeExternalFileName } from "@/lib/external-scan";
import { fingerprintOf } from "@/lib/scanner/checks";

type SeverityValue = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";

const SEVERITY_VALUES: SeverityValue[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];
const CLOSED_STATUSES = ["CLOSED", "ACCEPTED"];
const MAX_FINDINGS = 500;

const countField = z.coerce.number().int().min(0).max(MAX_FINDINGS).default(0);

const severityEnum = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]);

const findingSchema = z.object({
  title: z.string().trim().min(1, "Judul temuan wajib diisi").max(300, "Judul temuan maksimal 300 karakter"),
  severity: severityEnum,
  category: z.string().trim().max(160).optional(),
  cwe: z.string().trim().max(80).optional(),
  cvss: z.number().min(0).max(10).optional(),
  surface: z.string().trim().max(500).optional(),
  description: z.string().max(8000).optional(),
  impact: z.string().max(8000).optional(),
  evidence: z.string().max(8000).optional(),
  remediation: z.string().max(8000).optional(),
  reference: z.string().max(2000).optional(),
  tags: z.string().max(500).optional(),
});

type FindingInput = z.infer<typeof findingSchema>;

const findingsField = z.array(findingSchema).max(MAX_FINDINGS, `Maksimal ${MAX_FINDINGS} temuan per unggahan`);

const uploadSchema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  title: z.string().trim().max(180, "Judul maksimal 180 karakter").optional(),
  tool: z.string().trim().min(1, "Alat pemindai wajib dipilih").max(60),
  scanDate: z.string().optional(),
  criticalCount: countField,
  highCount: countField,
  mediumCount: countField,
  lowCount: countField,
  infoCount: countField,
  riskScore: z.preprocess(
    (value) => (value === "" || value == null ? undefined : value),
    z.coerce.number().min(0).max(100).optional(),
  ),
  notes: z.string().trim().max(4000, "Catatan maksimal 4000 karakter").optional(),
});

const updateSchema = uploadSchema.omit({ applicationId: true });

type SeverityCounts = Record<SeverityValue, number>;

function emptyCounts(): SeverityCounts {
  return { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
}

function countFindings(findings: FindingInput[]): SeverityCounts {
  const counts = emptyCounts();
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}

function withQuery(back: string, key: "ok" | "err", message: string): string {
  return `${back}${back.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`;
}

/** Normalizes a date-only input (`YYYY-MM-DD`) into a Date, or null when empty/invalid. */
function parseScanDate(value: string | undefined): Date | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const d = new Date(`${raw}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function readFindings(formData: FormData, back: string): FindingInput[] {
  const raw = formData.get("findings");
  if (typeof raw !== "string" || !raw.trim()) return [];

  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    redirect(withQuery(back, "err", "Daftar temuan tidak valid"));
  }
  const parsed = findingsField.safeParse(json);
  if (!parsed.success) {
    redirect(withQuery(back, "err", parsed.error.issues[0]?.message ?? "Daftar temuan tidak valid"));
  }
  return parsed.data;
}

/**
 * Creates generic findings from the manual severity summary. Used when the
 * uploaded file cannot be parsed (for example a PDF report) so the numbers the
 * user enters still become triageable vulnerability rows.
 */
function genericFindings(tool: string, counts: SeverityCounts, fallbackSurface: string): FindingInput[] {
  const toolLabel = EXTERNAL_SCAN_TOOL_META[tool]?.label ?? tool;
  const findings: FindingInput[] = [];
  for (const severity of SEVERITY_VALUES) {
    const total = counts[severity];
    for (let i = 0; i < total; i++) {
      const label = SEVERITY_META[severity].label;
      findings.push({
        title: `${toolLabel} — temuan ${label.toLowerCase()}${total > 1 ? ` #${i + 1}` : ""}`.slice(0, 300),
        severity,
        category: "A05:2021 Security Misconfiguration",
        surface: fallbackSurface,
        description: `Temuan ${label.toLowerCase()} dari laporan pemindaian ${toolLabel}.`,
        tags: toolLabel,
      });
    }
  }
  return findings;
}

function normalizeForFingerprint(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * External findings use a distinct fingerprint namespace so they never collide
 * with the built-in scanner's fingerprints. Re-importing the same report is
 * de-duplicated against active findings, and the existing disposition/tuning
 * rules are honoured just like for scanner findings.
 */
function externalFingerprint(finding: FindingInput): string {
  return fingerprintOf(
    "external",
    normalizeForFingerprint(finding.title),
    normalizeForFingerprint(finding.surface),
  ).toLowerCase();
}

async function uniqueExternalScanCode(year: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `EXT-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.externalScan.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `EXT-${year}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Generates `VULN-YYYY-NNNN` codes, checking the database in batches so a large
 * import does not fail on a unique constraint.
 */
async function uniqueVulnCodes(count: number): Promise<string[]> {
  if (count <= 0) return [];
  const year = new Date().getFullYear();
  const out: string[] = [];
  const taken = new Set<string>();
  let guard = 0;

  while (out.length < count && guard < 30) {
    guard += 1;
    const batch = new Set<string>();
    const needed = count - out.length;
    while (batch.size < needed) {
      batch.add(`VULN-${year}-${Math.floor(1000 + Math.random() * 9000)}`);
    }
    const existing = await prisma.vulnerability.findMany({
      where: { code: { in: [...batch] } },
      select: { code: true },
    });
    for (const row of existing) taken.add(row.code);
    for (const code of batch) {
      if (out.length >= count) break;
      if (taken.has(code)) continue;
      taken.add(code);
      out.push(code);
    }
  }

  // Extremely unlikely fallback when the 4-digit namespace is exhausted.
  let suffix = 0;
  while (out.length < count) {
    out.push(`VULN-${year}-${Date.now().toString(36).toUpperCase()}${suffix++}`);
  }
  return out;
}

function revalidateExternalScanViews(applicationId?: string) {
  revalidatePath("/external-scans");
  revalidatePath("/reports");
  revalidatePath("/vulnerabilities");
  revalidatePath("/");
  if (applicationId) revalidatePath(`/applications/${applicationId}`);
}

type PreparedFinding = {
  fingerprint: string;
  severity: SeverityValue;
  title: string;
  category: string;
  cwe: string | null;
  cvss: number | null;
  surface: string | null;
  description: string | null;
  impact: string | null;
  evidence: string | null;
  remediation: string | null;
  reference: string | null;
  tags: string | null;
  publishedAt: Date;
};

/**
 * Applies duplicate detection and disposition rules, then builds the rows to
 * insert into the same `Vulnerability` table used by the internal scanner.
 */
async function prepareFindings(input: {
  applicationId: string;
  appUrl: string | null;
  tool: string;
  publishedAt: Date;
  findings: FindingInput[];
}): Promise<{ rows: PreparedFinding[]; skipped: number }> {
  const toolLabel = EXTERNAL_SCAN_TOOL_META[input.tool]?.label ?? input.tool;
  const [existing, rules] = await Promise.all([
    prisma.vulnerability.findMany({
      where: { applicationId: input.applicationId, fingerprint: { not: null } },
      select: { fingerprint: true, status: true },
    }),
    prisma.findingRule.findMany({
      where: { applicationId: input.applicationId },
      select: { fingerprint: true, action: true, severityOverride: true },
    }),
  ]);

  const blocking = new Set(
    existing
      .filter((v) => !CLOSED_STATUSES.includes(v.status))
      .map((v) => (v.fingerprint ?? "").toLowerCase())
      .filter(Boolean),
  );
  const suppressed = new Set<string>();
  const accepted = new Set<string>();
  const severityOverride = new Map<string, SeverityValue>();
  for (const rule of rules) {
    const fp = rule.fingerprint.toLowerCase();
    if (rule.action === "SUPPRESS") suppressed.add(fp);
    else if (rule.action === "ACCEPT") accepted.add(fp);
    else if (rule.action === "SEVERITY" && rule.severityOverride) severityOverride.set(fp, rule.severityOverride);
  }

  const seen = new Set<string>();
  const rows: PreparedFinding[] = [];
  let skipped = 0;

  for (const finding of input.findings) {
    const fingerprint = externalFingerprint(finding);
    if (suppressed.has(fingerprint) || accepted.has(fingerprint)) {
      skipped += 1;
      continue;
    }
    if (blocking.has(fingerprint) || seen.has(fingerprint)) {
      skipped += 1;
      continue;
    }
    seen.add(fingerprint);

    const severity = severityOverride.get(fingerprint) ?? finding.severity;
    const tags = [toolLabel, finding.tags?.trim()].filter(Boolean).join(", ");

    rows.push({
      fingerprint,
      severity,
      title: finding.title.trim(),
      category: finding.category?.trim() || "A05:2021 Security Misconfiguration",
      cwe: finding.cwe?.trim() || null,
      cvss: typeof finding.cvss === "number" && Number.isFinite(finding.cvss) ? finding.cvss : null,
      surface: finding.surface?.trim() || input.appUrl || "aplikasi",
      description: finding.description?.trim() || null,
      impact: finding.impact?.trim() || null,
      evidence: finding.evidence?.trim() || null,
      remediation: finding.remediation?.trim() || null,
      reference: finding.reference?.trim() || null,
      tags: tags || null,
      publishedAt: input.publishedAt,
    });
  }

  return { rows, skipped };
}

/**
 * Uploads a third-party scan result (Acunetix, Nessus, Burp, ZAP, ...) and
 * attaches it to an application. Parsed findings become normal `Vulnerability`
 * rows (source `EXTERNAL`) so they share the triage/remediation/verification
 * workflow with the internal scanner. The file bytes are stored in the database
 * so they are exported together with the application PDF report.
 */
export async function uploadExternalScan(formData: FormData) {
  const user = await requireStaff();
  const back = String(formData.get("back") ?? "/external-scans");

  const submitted = readFindings(formData, back);
  const parsed = uploadSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(withQuery(back, "err", parsed.error.issues[0]?.message ?? "Data tidak valid"));
  }
  const data = parsed.data;

  const file = formData.get("file");
  if (!(file instanceof File)) {
    redirect(withQuery(back, "err", "Berkas hasil pemindaian wajib diunggah"));
  }
  const fileName = safeExternalFileName(file.name || "laporan");
  const size = file.size;
  const buffer = Buffer.from(await file.arrayBuffer());
  const validation = validateExternalFile({
    name: fileName,
    size,
    head: new Uint8Array(buffer.subarray(0, 8)),
  });
  if (!validation.ok) {
    redirect(withQuery(back, "err", validation.error));
  }

  const app = await prisma.application.findUnique({
    where: { id: data.applicationId },
    select: { id: true, name: true, url: true, opdId: true },
  });
  if (!app) redirect(withQuery(back, "err", "Aplikasi tidak ditemukan"));

  const counts: SeverityCounts = {
    CRITICAL: data.criticalCount,
    HIGH: data.highCount,
    MEDIUM: data.mediumCount,
    LOW: data.lowCount,
    INFO: data.infoCount,
  };
  const manualTotal = counts.CRITICAL + counts.HIGH + counts.MEDIUM + counts.LOW + counts.INFO;
  if (manualTotal > MAX_FINDINGS) {
    redirect(withQuery(back, "err", `Jumlah temuan melebihi batas ${MAX_FINDINGS} per unggahan`));
  }

  // Parsed/edited findings take priority. When the report cannot be parsed the
  // manual summary is expanded into generic findings so nothing is lost.
  const findings =
    submitted.length > 0 ? submitted : manualTotal > 0 ? genericFindings(data.tool, counts, app.url ?? "aplikasi") : [];
  const summaryCounts = findings.length > 0 ? countFindings(findings) : counts;
  const findingsCount = findings.length > 0 ? findings.length : manualTotal;

  const title = data.title?.trim() || `Hasil pemindaian ${EXTERNAL_SCAN_TOOL_META[data.tool]?.label ?? data.tool} — ${app.name}`;
  const riskScore = typeof data.riskScore === "number" ? data.riskScore : null;
  const scanDate = parseScanDate(data.scanDate);
  const publishedAt = scanDate ?? new Date();

  const prepared = await prepareFindings({
    applicationId: app.id,
    appUrl: app.url,
    tool: data.tool,
    publishedAt,
    findings,
  });

  const codes = await uniqueVulnCodes(prepared.rows.length);
  const code = await uniqueExternalScanCode(new Date().getFullYear());

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.externalScan.create({
      data: {
        code,
        title,
        tool: data.tool,
        scanDate,
        findingsCount,
        criticalCount: summaryCounts.CRITICAL,
        highCount: summaryCounts.HIGH,
        mediumCount: summaryCounts.MEDIUM,
        lowCount: summaryCounts.LOW,
        infoCount: summaryCounts.INFO,
        riskScore,
        notes: data.notes?.trim() || null,
        fileName,
        mimeType: validation.mime,
        fileSize: size,
        fileData: buffer,
        applicationId: app.id,
        uploadedById: user.id,
      },
    });

    if (prepared.rows.length > 0) {
      await tx.vulnerability.createMany({
        data: prepared.rows.map((row, index) => ({
          code: codes[index],
          title: row.title,
          category: row.category,
          cwe: row.cwe,
          cvss: row.cvss,
          severity: row.severity,
          status: "NEW",
          surface: row.surface,
          description: row.description,
          impact: row.impact,
          evidence: row.evidence,
          remediation: row.remediation,
          reference: row.reference,
          tags: row.tags,
          publishedAt: row.publishedAt,
          dueDate: new Date(row.publishedAt.getTime() + (SLA_DAYS[row.severity] ?? 30) * 86400000),
          applicationId: app.id,
          externalScanId: created.id,
          source: "EXTERNAL",
          fingerprint: row.fingerprint,
          assigneeId: user.id,
        })),
      });
    }

    return created;
  });

  const createdCount = prepared.rows.length;
  const criticalCreated = prepared.rows.filter((r) => r.severity === "CRITICAL" || r.severity === "HIGH").length;

  await prisma.activityLog.create({
    data: {
      action: "Hasil pemindaian pihak ketiga diunggah",
      detail:
        `${record.code} · ${data.tool} · ${app.name} · ${findingsCount} temuan · ` +
        `${createdCount} masuk daftar kerentanan${prepared.skipped ? ` · ${prepared.skipped} duplikat/dilewati` : ""} · ` +
        `${(size / 1024).toFixed(0)} KB`,
      userId: user.id,
      icon: "upload",
      entity: "external-scan",
      entityId: record.id,
    },
  });

  if (createdCount > 0) {
    const opdUsers = await prisma.user.findMany({
      where: { opdId: app.opdId, isActive: true },
      select: { id: true },
    });
    if (opdUsers.length > 0) {
      await prisma.notification.createMany({
        data: opdUsers.map((u) => ({
          title: "Temuan dari pemindaian pihak ketiga",
          message:
            `${createdCount} temuan dari laporan ${EXTERNAL_SCAN_TOOL_META[data.tool]?.label ?? data.tool} pada ${app.name} ` +
            `masuk ke daftar kerentanan.` +
            (criticalCreated ? ` Termasuk ${criticalCreated} temuan kritis/tinggi.` : ""),
          type: criticalCreated ? "critical" : "warning",
          link: `/applications/${app.id}?tab=temuan`,
          userId: u.id,
        })),
      });
    }
  }

  revalidateExternalScanViews(app.id);
  redirect(
    withQuery(
      back,
      "ok",
      `Hasil pemindaian ${EXTERNAL_SCAN_TOOL_META[data.tool]?.label ?? data.tool} tersimpan (${record.code}) · ` +
        `${createdCount} temuan masuk ke daftar kerentanan` +
        (prepared.skipped ? `, ${prepared.skipped} duplikat/dilewati` : ""),
    ),
  );
}

/** Edits the metadata of an uploaded third-party scan result. */
export async function updateExternalScan(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") ?? "");
  const back = String(formData.get("back") ?? "/external-scans");

  const parsed = updateSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(withQuery(back, "err", parsed.error.issues[0]?.message ?? "Data tidak valid"));
  }
  const data = parsed.data;

  const existing = await prisma.externalScan.findUnique({
    where: { id },
    select: { id: true, code: true, applicationId: true, title: true },
  });
  if (!existing) redirect(withQuery(back, "err", "Data pemindaian tidak ditemukan"));

  const linked = await prisma.vulnerability.groupBy({
    by: ["severity"],
    where: { externalScanId: id },
    _count: true,
  });
  const linkedTotal = linked.reduce((sum, row) => sum + row._count, 0);

  let counts: SeverityCounts;
  if (linkedTotal > 0) {
    // Once findings are imported, the summary must follow the live records.
    counts = emptyCounts();
    for (const row of linked) counts[row.severity] += row._count;
  } else {
    counts = {
      CRITICAL: data.criticalCount,
      HIGH: data.highCount,
      MEDIUM: data.mediumCount,
      LOW: data.lowCount,
      INFO: data.infoCount,
    };
  }

  const findingsCount = counts.CRITICAL + counts.HIGH + counts.MEDIUM + counts.LOW + counts.INFO;

  await prisma.externalScan.update({
    where: { id },
    data: {
      title: data.title?.trim() || existing.title,
      tool: data.tool,
      scanDate: parseScanDate(data.scanDate),
      findingsCount,
      criticalCount: counts.CRITICAL,
      highCount: counts.HIGH,
      mediumCount: counts.MEDIUM,
      lowCount: counts.LOW,
      infoCount: counts.INFO,
      riskScore: typeof data.riskScore === "number" ? data.riskScore : null,
      notes: data.notes?.trim() || null,
    },
  });

  revalidateExternalScanViews(existing.applicationId);
  redirect(withQuery(back, "ok", `Data ${existing.code} diperbarui`));
}

/** Deletes an uploaded third-party scan result and its imported findings. */
export async function deleteExternalScan(formData: FormData) {
  const user = await requireStaff();
  const id = String(formData.get("id") ?? "");
  const back = String(formData.get("back") ?? "/external-scans");
  if (!canManage(user.role)) {
    redirect(withQuery(back, "err", "Hanya administrator yang dapat menghapus hasil pemindaian pihak ketiga"));
  }

  const record = await prisma.externalScan.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      tool: true,
      fileName: true,
      applicationId: true,
      _count: { select: { vulnerabilities: true } },
    },
  });
  if (!record) redirect(withQuery(back, "err", "Data pemindaian tidak ditemukan"));

  // The relation uses onDelete: Cascade, so the imported findings are removed
  // together with the report.
  await prisma.externalScan.delete({ where: { id } });

  await prisma.activityLog.create({
    data: {
      action: "Hasil pemindaian pihak ketiga dihapus",
      detail:
        `${record.code} · ${record.tool} · ${record.fileName}` +
        (record._count.vulnerabilities ? ` · ${record._count.vulnerabilities} temuan impor dihapus` : ""),
      userId: user.id,
      icon: "trash",
      entity: "external-scan",
      entityId: id,
    },
  });

  revalidateExternalScanViews(record.applicationId);
  redirect(
    withQuery(
      back,
      "ok",
      `Data ${record.code} dihapus` +
        (record._count.vulnerabilities ? ` beserta ${record._count.vulnerabilities} temuan impornya` : ""),
    ),
  );
}