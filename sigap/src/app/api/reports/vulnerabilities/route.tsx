import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { OPEN_VULN_STATUSES, SEVERITIES, SEVERITY_META, VULN_STATUS_META } from "@/lib/constants";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
import { VulnerabilitiesReportDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const severity = url.searchParams.get("severity") ?? "";
  const status = url.searchParams.get("status") ?? "";
  const opdId = url.searchParams.get("opd") ?? "";

  const and: Prisma.VulnerabilityWhereInput[] = [];
  if (user.role === "OPD" && user.opdId) and.push({ application: { opdId: user.opdId } });
  else if (opdId) and.push({ application: { opdId } });
  if (q) {
    and.push({
      OR: [
        { title: { contains: q } },
        { code: { contains: q } },
        { surface: { contains: q } },
        { application: { name: { contains: q } } },
      ],
    });
  }
  if (severity && SEVERITIES.includes(severity as never)) and.push({ severity: severity as never });
  if (status === "open") and.push({ status: { in: [...OPEN_VULN_STATUSES] } });
  else if (status && VULN_STATUS_META[status]) and.push({ status: status as never });

  const where: Prisma.VulnerabilityWhereInput = and.length ? { AND: and } : {};

  const [items, grouped, openCount] = await Promise.all([
    prisma.vulnerability.findMany({
      where,
      include: {
        application: { include: { opd: true } },
        assignee: { select: { name: true } },
      },
      orderBy: { publishedAt: "desc" },
      take: 500,
    }),
    prisma.vulnerability.groupBy({ by: ["severity"], where, _count: true }),
    prisma.vulnerability.count({ where: { AND: [...and, { status: { in: [...OPEN_VULN_STATUSES] } }] } }),
  ]);

  const countOf = (s: string) => grouped.find((g) => g.severity === s)?._count ?? 0;

  const filters = [
    q ? { label: "Pencarian", value: q } : null,
    severity ? { label: "Severity", value: SEVERITY_META[severity]?.label ?? severity } : null,
    status ? { label: "Status", value: status === "open" ? "Terbuka" : VULN_STATUS_META[status]?.label ?? status } : null,
    opdId ? { label: "Perangkat daerah", value: opdId } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  await logReport({
    code: reportCode("RPT-VULNS"),
    title: "Rekapitulasi kerentanan aplikasi OPD",
    type: "VULNERABILITIES",
    filters: JSON.stringify({ q, severity, status, opd: opdId }),
  });

  return renderPdfResponse(
    <VulnerabilitiesReportDoc
      items={items}
      filters={filters}
      summary={{ total: items.length, critical: countOf("CRITICAL"), high: countOf("HIGH"), open: openCount }}
    />,
    pdfFilename("rekap-kerentanan"),
  );
}