import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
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
        },
        orderBy: [{ severity: "asc" }, { publishedAt: "desc" }],
      },
    },
  });

  if (!app) return new Response("Aplikasi tidak ditemukan", { status: 404 });
  if (user.role === "OPD" && app.opdId !== user.opdId) return new Response("Forbidden", { status: 403 });

  await logReport({
    code: reportCode("RPT-APP"),
    title: `Laporan keamanan ${app.name}`,
    type: "APPLICATION",
    filters: JSON.stringify({ applicationId: app.id }),
  });

  return renderPdfResponse(<ApplicationReportDoc app={app} />, pdfFilename(`laporan-${app.name}`));
}