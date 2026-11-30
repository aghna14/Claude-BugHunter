import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function contentDisposition(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const record = await prisma.externalScan.findUnique({
    where: { id },
    select: {
      fileName: true,
      mimeType: true,
      fileData: true,
      application: { select: { opdId: true } },
    },
  });
  if (!record) return new Response("Berkas tidak ditemukan", { status: 404 });
  if (user.role === "OPD" && record.application.opdId !== user.opdId) {
    return new Response("Forbidden", { status: 403 });
  }

  const body = new Uint8Array(record.fileData);
  return new Response(body, {
    headers: {
      "Content-Type": record.mimeType || "application/octet-stream",
      "Content-Disposition": contentDisposition(record.fileName),
      "Content-Length": String(body.byteLength),
      "Cache-Control": "private, no-store",
    },
  });
}