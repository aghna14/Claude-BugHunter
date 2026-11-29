import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lightweight status endpoint used by the scan progress UI. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "OPD") return Response.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const job = await prisma.scanJob.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      status: true,
      engine: true,
      findingsCount: true,
      error: true,
      summary: true,
      log: true,
      durationMs: true,
      startedAt: true,
      finishedAt: true,
    },
  });
  if (!job) return Response.json({ error: "Pemindaian tidak ditemukan" }, { status: 404 });

  const log = job.log && job.log.length > 8000 ? `...\n${job.log.slice(-8000)}` : job.log;
  return Response.json({ ...job, log });
}