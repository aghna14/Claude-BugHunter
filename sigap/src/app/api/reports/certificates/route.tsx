import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { renderPdfResponse, logReport, reportCode, pdfFilename } from "@/lib/pdf/render";
import { CertificatesReportDoc } from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "";

  const scope = user.role === "OPD" && user.opdId ? { application: { opdId: user.opdId } } : {};

  const items = await prisma.certificate.findMany({
    where: {
      ...scope,
      ...(status ? { status: status as never } : {}),
    },
    include: { application: { include: { opd: true } } },
    orderBy: { issuedAt: "desc" },
  });

  const all = await prisma.certificate.findMany({ where: scope, select: { status: true, verificationCount: true } });

  const summary = {
    active: all.filter((c) => c.status === "ACTIVE").length,
    expired: all.filter((c) => c.status === "EXPIRED").length,
    revoked: all.filter((c) => c.status === "REVOKED").length,
    verifications: all.reduce((sum, c) => sum + c.verificationCount, 0),
  };

  await logReport({
    code: reportCode("RPT-CERT"),
    title: "Rekapitulasi sertifikat keamanan",
    type: "CERTIFICATES",
    filters: JSON.stringify({ status }),
  });

  return renderPdfResponse(<CertificatesReportDoc items={items} summary={summary} />, pdfFilename("rekap-sertifikat"));
}