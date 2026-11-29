import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { executeScan, isScanRunning } from "@/lib/scanner/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Kick off a queued scan. Returns immediately; the runner executes in-process and
 * the client polls GET /api/scans/:id for progress.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "OPD") return Response.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const job = await prisma.scanJob.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!job) return Response.json({ error: "Pemindaian tidak ditemukan" }, { status: 404 });

  if (isScanRunning(id) || job.status === "RUNNING") {
    return Response.json({ started: false, status: "RUNNING" });
  }
  if (job.status === "DONE") {
    return Response.json({ started: false, status: "DONE" });
  }
  if (job.status === "CANCELLED") {
    return Response.json({ started: false, status: "CANCELLED" }, { status: 409 });
  }

  // Fire-and-forget: executeScan catches its own errors and updates the job row.
  void executeScan(id);
  return Response.json({ started: true, status: "QUEUED" });
}