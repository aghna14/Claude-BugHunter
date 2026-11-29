import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
import { ScanReportDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PDF report for one scan job (staff-only, mirrors /scans access rules).
 * Uses the same render/log helpers as the other /api/reports/* routes.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (user.role === "OPD") return new Response("Forbidden", { status: 403 });

  const { id } = await params;
  const job = await prisma.scanJob.findUnique({
    where: { id },
    include: {
      application: { include: { opd: true } },
      triggeredBy: { select: { name: true } },
      vulnerabilities: {
        select: {
          code: true,
          title: true,
          category: true,
          severity: true,
          status: true,
          cwe: true,
          surface: true,
          description: true,
          evidence: true,
          remediation: true,
        },
        orderBy: [{ severity: "asc" }, { publishedAt: "desc" }],
      },
    },
  });

  if (!job) return new Response("Pemindaian tidak ditemukan", { status: 404 });

  await logReport({
    code: reportCode("RPT-SCAN"),
    title: `Laporan pemindaian ${job.code} — ${job.application.name}`,
    type: "SCAN",
    filters: JSON.stringify({ scanJobId: job.id, profile: job.profile }),
  });

  return renderPdfResponse(
    <ScanReportDoc job={job} />,
    pdfFilename(`pemindaian-${job.application.name}-${job.code}`),
  );
}