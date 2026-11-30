import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Recomputes the severity summary stored on an `ExternalScan` from the
 * vulnerabilities imported from it. Severity overrides and deletions happen on
 * the `Vulnerability` rows, so without this the stored counts would drift from
 * the live triage data.
 */
export async function recountExternalScan(externalScanId: string | null | undefined): Promise<void> {
  if (!externalScanId) return;
  const rows = await prisma.vulnerability.groupBy({
    by: ["severity"],
    where: { externalScanId },
    _count: true,
  });

  const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  let total = 0;
  for (const row of rows) {
    counts[row.severity] = row._count;
    total += row._count;
  }

  await prisma.externalScan
    .update({
      where: { id: externalScanId },
      data: {
        findingsCount: total,
        criticalCount: counts.CRITICAL,
        highCount: counts.HIGH,
        mediumCount: counts.MEDIUM,
        lowCount: counts.LOW,
        infoCount: counts.INFO,
      },
    })
    .catch(() => {});
}