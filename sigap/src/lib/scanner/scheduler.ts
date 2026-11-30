import "server-only";

import { prisma } from "@/lib/prisma";
import { loadScannerConfig } from "./config";
import { executeScan } from "./runner";

/**
 * Scheduled re-scanning (Phase 1).
 *
 * A single in-process tick looks for applications whose `scanNextAt` is due,
 * creates one QUEUED job per application, advances the next run, then executes
 * the jobs sequentially. It is guarded against overlapping ticks and against
 * piling jobs onto an application that already has one queued or running.
 *
 * Nothing happens unless a Super Admin turns scheduling on AND a staff member
 * enables it for a specific application.
 */

let ticking = false;
let interval: ReturnType<typeof setInterval> | null = null;
let started = false;

const PENDING_STATUSES = ["QUEUED", "RUNNING"] as const;
const MAX_PER_TICK = 5;

async function uniqueScanCode(year: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `SCAN-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.scanJob.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `SCAN-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export type ScheduledTickResult = { created: number; ran: string[]; skipped: boolean };

export async function runDueScheduledScans(): Promise<ScheduledTickResult> {
  if (ticking) return { created: 0, ran: [], skipped: true };
  ticking = true;
  try {
    const config = await loadScannerConfig();
    if (!config.enableSchedule) return { created: 0, ran: [], skipped: true };

    const now = new Date();
    const due = await prisma.application.findMany({
      where: {
        scanEnabled: true,
        url: { not: null },
        OR: [{ scanNextAt: null }, { scanNextAt: { lte: now } }],
      },
      select: { id: true, name: true, url: true, scanProfile: true, scanIntervalHours: true },
      orderBy: { scanNextAt: "asc" },
      take: MAX_PER_TICK,
    });
    if (!due.length) return { created: 0, ran: [], skipped: false };

    // Skip applications that already have a queued/running scan.
    const pending = await prisma.scanJob.findMany({
      where: { applicationId: { in: due.map((a) => a.id) }, status: { in: [...PENDING_STATUSES] } },
      select: { applicationId: true },
    });
    const busy = new Set(pending.map((p) => p.applicationId));

    const ran: string[] = [];
    let created = 0;
    const year = now.getFullYear();

    for (const app of due) {
      if (!app.url || busy.has(app.id)) continue;
      const hours = Number.isFinite(app.scanIntervalHours) && app.scanIntervalHours > 0 ? app.scanIntervalHours : 168;
      const code = await uniqueScanCode(year);

      const job = await prisma.scanJob.create({
        data: {
          code,
          status: "QUEUED",
          profile: app.scanProfile,
          purpose: "SCHEDULED",
          target: app.url,
          engine: "builtin",
          applicationId: app.id,
          consentedAt: now,
        },
        select: { id: true, code: true },
      });

      // Advance the schedule *before* running so a slow scan cannot cause the
      // same application to be scheduled twice on the next tick.
      await prisma.application.update({
        where: { id: app.id },
        data: { scanLastAt: now, scanNextAt: new Date(now.getTime() + hours * 3_600_000) },
      });

      created++;
      await executeScan(job.id);
      ran.push(job.code);
    }

    return { created, ran, skipped: false };
  } catch (e) {
    console.error(`[scheduler] tick gagal: ${(e as Error).message}`);
    return { created: 0, ran: [], skipped: false };
  } finally {
    ticking = false;
  }
}

/**
 * Start the background tick. Called once from instrumentation.ts on the Node
 * runtime. The first tick is delayed so the server and database connection are
 * ready before any scan starts.
 */
export function startScheduler(): void {
  if (started) return;
  if (process.env.SCANNER_SCHEDULER_DISABLED === "true") return;
  started = true;

  const raw = Number(process.env.SCANNER_SCHEDULER_TICK_MINUTES ?? 15);
  const minutes = Number.isFinite(raw) ? Math.min(1440, Math.max(1, Math.trunc(raw))) : 15;

  const first = setTimeout(() => {
    void runDueScheduledScans();
  }, 20_000);
  first.unref?.();

  interval = setInterval(() => {
    void runDueScheduledScans();
  }, minutes * 60_000);
  interval.unref?.();

  console.info(`[scheduler] aktif — tick setiap ${minutes} menit (dapat dimatikan Super Admin).`);
}