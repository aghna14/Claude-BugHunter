import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { APP_STATUS_META, OPEN_VULN_STATUSES } from "@/lib/constants";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
import { ApplicationsInventoryDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "";
  const opdId = url.searchParams.get("opd") ?? "";

  const and: Prisma.ApplicationWhereInput[] = [];
  if (user.role === "OPD" && user.opdId) and.push({ opdId: user.opdId });
  else if (opdId) and.push({ opdId });
  if (status && APP_STATUS_META[status]) and.push({ status: status as never });

  const where: Prisma.ApplicationWhereInput = and.length ? { AND: and } : {};

  const items = await prisma.application.findMany({
    where,
    include: {
      opd: true,
      certificate: true,
      _count: { select: { vulnerabilities: true } },
      vulnerabilities: { where: { status: { in: [...OPEN_VULN_STATUSES] } }, select: { id: true } },
    },
    orderBy: [{ opd: { name: "asc" } }, { name: "asc" }],
  });

  const summary = {
    total: items.length,
    certified: items.filter((a) => a.status === "CERTIFIED").length,
    inProcess: items.filter((a) => ["SUBMITTED", "REVIEW", "APPROVED"].includes(a.status)).length,
    revision: items.filter((a) => ["REVISION", "REJECTED"].includes(a.status)).length,
    openVulns: items.reduce((sum, a) => sum + a.vulnerabilities.length, 0),
  };

  await logReport({
    code: reportCode("RPT-APPS"),
    title: "Inventaris aplikasi perangkat daerah",
    type: "APPLICATIONS",
    filters: JSON.stringify({ status, opd: opdId }),
  });

  return renderPdfResponse(
    <ApplicationsInventoryDoc items={items} summary={summary} />,
    pdfFilename("inventaris-aplikasi"),
  );
}