import crypto from "node:crypto";
import { runDueScheduledScans } from "@/lib/scanner/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Optional externally-driven scheduler tick.
 *
 * The in-process interval started by instrumentation.ts is the primary driver.
 * This endpoint exists so an operator can drive the same tick from an OS cron /
 * systemd timer instead. It requires SCANNER_CRON_SECRET and a matching
 * `x-scanner-cron` header, so it cannot be triggered by an anonymous caller.
 */
function authorised(req: Request): boolean {
  const secret = process.env.SCANNER_CRON_SECRET;
  if (!secret) return false;
  const provided = req.headers.get("x-scanner-cron") ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function handle(req: Request) {
  if (!process.env.SCANNER_CRON_SECRET) {
    return Response.json({ error: "SCANNER_CRON_SECRET belum diatur." }, { status: 503 });
  }
  if (!authorised(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runDueScheduledScans();
  return Response.json(result);
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}