import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { renderPdfResponse, logReport, reportCode, pdfFilename, type PdfAttachment } from "@/lib/pdf/render";
import { ApplicationReportDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      opd: true,
      certificate: true,
      assessments: {
        select: { code: true, title: true, type: true, status: true, riskScore: true, completedAt: true },
        orderBy: { createdAt: "desc" },
      },
      vulnerabilities: {
        include: {
          application: { include: { opd: true } },
          assignee: { select: { name: true } },
          externalScan: { select: { tool: true } },
        },
        orderBy: [{ severity: "asc" }, { publishedAt: "desc" }],
      },
      // Third-party scan results (Acunetix, Nessus, ...) attached to this app.
      externalScans: {
        include: { uploadedBy: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!app) return new Response("Aplikasi tidak ditemukan", { status: 404 });
  if (user.role === "OPD" && app.opdId !== user.opdId) return new Response("Forbidden", { status: 403 });

  // Attach the original PDF reports so the generated document carries them
  // after the LINMAS summary. Non-PDF uploads stay downloadable from the app.
  const attachments: PdfAttachment[] = app.externalScans
    .filter((e) => e.mimeType === "application/pdf")
    .map((e) => ({
      name: e.fileName,
      data: new Uint8Array(e.fileData),
      mimeType: e.mimeType,
    }));

  const docApp = {
    ...app,
    externalScans: app.externalScans.map((e) => ({
      code: e.code,
      title: e.title,
      tool: e.tool,
      scanDate: e.scanDate,
      findingsCount: e.findingsCount,
      criticalCount: e.criticalCount,
      highCount: e.highCount,
      mediumCount: e.mediumCount,
      lowCount: e.lowCount,
      infoCount: e.infoCount,
      riskScore: e.riskScore,
      notes: e.notes,
      fileName: e.fileName,
      fileSize: e.fileSize,
      createdAt: e.createdAt,
      uploadedBy: e.uploadedBy,
    })),
  };

  await logReport({
    code: reportCode("RPT-APP"),
    title: `Laporan keamanan ${app.name}`,
    type: "APPLICATION",
    filters: JSON.stringify({
      applicationId: app.id,
      externalScans: app.externalScans.length,
    }),
  });

  return renderPdfResponse(
    <ApplicationReportDoc app={docApp} />,
    pdfFilename(`laporan-${app.name}`),
    attachments,
  );
}