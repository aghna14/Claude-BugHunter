import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { buildCertificatePdf } from "@/lib/certificate-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dokumen sertifikat (A4). Bila sertifikat sudah ditandatangani secara
 * elektronik, byte PDF hasil TTE yang disimpan itulah yang dikirim — dokumen
 * tidak pernah dirender ulang setelah ditandatangani agar tanda tangannya tetap
 * sah. Sebelum ditandatangani, PDF dibuat saat permintaan.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { code } = await params;
  const url = new URL(req.url);
  const download = url.searchParams.get("download") === "1";

  const cert = await prisma.certificate.findUnique({
    where: { code },
    include: { application: { include: { opd: true } }, issuedBy: true },
  });
  if (!cert) {
    return NextResponse.json({ error: "Sertifikat tidak ditemukan" }, { status: 404 });
  }

  let bytes: Uint8Array<ArrayBuffer>;
  let filename: string;

  if (cert.tteFileData && cert.tteFileData.byteLength > 0) {
    bytes = new Uint8Array(cert.tteFileData);
    filename = cert.tteFileName || `sertifikat-${cert.code}.pdf`;
  } else {
    const built = await buildCertificatePdf(cert, { baseUrl: url.origin });
    bytes = built.buffer;
    filename = built.filename;
  }

  const safeName = filename.replace(/[^a-zA-Z0-9-_.]+/g, "-");
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Certificate-Tte": cert.tteSignedAt ? "signed" : "unsigned",
    },
  });
}