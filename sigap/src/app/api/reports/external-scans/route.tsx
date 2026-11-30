import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { EXTERNAL_SCAN_TOOL_META } from "@/lib/constants";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
import { ExternalScansReportDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const tool = url.searchParams.get("tool") ?? "";
  const appId = url.searchParams.get("app") ?? "";
  const opdId = url.searchParams.get("opd") ?? "";

  const and: Prisma.ExternalScanWhereInput[] = [];
  if (user.role === "OPD" && user.opdId) and.push({ application: { opdId: user.opdId } });
  else if (opdId) and.push({ application: { opdId } });
  if (appId) and.push({ applicationId: appId });
  if (tool && EXTERNAL_SCAN_TOOL_META[tool]) and.push({ tool });
  if (q) {
    and.push({
      OR: [
        { title: { contains: q } },
        { code: { contains: q } },
        { fileName: { contains: q } },
        { application: { name: { contains: q } } },
      ],
    });
  }
  const where: Prisma.ExternalScanWhereInput = and.length ? { AND: and } : {};

  const [items, app, opd] = await Promise.all([
    prisma.externalScan.findMany({
      where,
      select: {
        code: true,
        title: true,
        tool: true,
        scanDate: true,
        findingsCount: true,
        criticalCount: true,
        highCount: true,
        mediumCount: true,
        lowCount: true,
        infoCount: true,
        riskScore: true,
        fileName: true,
        fileSize: true,
        createdAt: true,
        application: { select: { name: true, opd: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    appId ? prisma.application.findUnique({ where: { id: appId }, select: { name: true } }) : Promise.resolve(null),
    opdId ? prisma.opd.findUnique({ where: { id: opdId }, select: { name: true } }) : Promise.resolve(null),
  ]);

  const summary = items.reduce(
    (acc, e) => {
      acc.findings += e.findingsCount;
      acc.critical += e.criticalCount;
      acc.high += e.highCount;
      return acc;
    },
    { total: items.length, findings: 0, critical: 0, high: 0 },
  );

  const filters = [
    q ? { label: "Pencarian", value: q } : null,
    app ? { label: "Aplikasi", value: app.name } : null,
    opd ? { label: "Perangkat daerah", value: opd.name } : null,
    tool ? { label: "Alat", value: EXTERNAL_SCAN_TOOL_META[tool]?.label ?? tool } : null,
  ].filter((f): f is { label: string; value: string } => Boolean(f));

  await logReport({
    code: reportCode("RPT-EXT"),
    title: "Rekapitulasi pemindaian eksternal",
    type: "EXTERNAL_SCANS",
    filters: JSON.stringify({ q, tool, appId, opdId, count: items.length }),
  });

  return renderPdfResponse(
    <ExternalScansReportDoc items={items} filters={filters} summary={summary} />,
    pdfFilename("rekap-pemindaian-eksternal"),
  );
}