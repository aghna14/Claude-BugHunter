import type { Finding, Severity } from "./types";

/**
 * Cross-scan diffing (Phase 1).
 *
 * Each completed scan stores a compact snapshot of the findings it *detected*
 * (before de-duplication). Comparing two snapshots tells us what is new, what
 * disappeared, and what persists. Because the snapshot records detection rather
 * than persistence in the Vulnerability table, a finding that was already known
 * still appears in every snapshot where the scanner reproduces it.
 */

export type SnapshotEntry = {
  fp: string;
  title: string;
  severity: Severity;
  category?: string;
  surface?: string;
};

export type ScanSnapshot = {
  at: string;
  profile: string;
  purpose: string;
  detected: SnapshotEntry[];
};

export type ScanDiff = {
  newFindings: SnapshotEntry[];
  resolved: SnapshotEntry[];
  persisting: SnapshotEntry[];
};

const RANK: Record<Severity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };

function bySeverity(a: SnapshotEntry, b: SnapshotEntry): number {
  return (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9) || a.title.localeCompare(b.title);
}

export function snapshotFromFindings(
  findings: Finding[],
  meta: { profile: string; purpose: string },
): ScanSnapshot {
  const seen = new Set<string>();
  const detected: SnapshotEntry[] = [];
  for (const f of findings) {
    const fp = (f.fingerprint || "").toLowerCase();
    if (!fp || seen.has(fp)) continue;
    seen.add(fp);
    detected.push({
      fp,
      title: f.title,
      severity: f.severity,
      category: f.category,
      surface: f.surface,
    });
  }
  detected.sort(bySeverity);
  return {
    at: new Date().toISOString(),
    profile: meta.profile,
    purpose: meta.purpose,
    detected,
  };
}

export function parseSnapshot(raw: string | null | undefined): ScanSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ScanSnapshot>;
    if (!parsed || !Array.isArray(parsed.detected)) return null;
    const detected = parsed.detected
      .filter((e): e is SnapshotEntry => Boolean(e && typeof e.fp === "string" && typeof e.title === "string"))
      .map((e) => ({
        fp: e.fp.toLowerCase(),
        title: e.title,
        severity: (e.severity as Severity) ?? "INFO",
        category: e.category,
        surface: e.surface,
      }));
    return {
      at: typeof parsed.at === "string" ? parsed.at : "",
      profile: typeof parsed.profile === "string" ? parsed.profile : "",
      purpose: typeof parsed.purpose === "string" ? parsed.purpose : "MANUAL",
      detected,
    };
  } catch {
    return null;
  }
}

/**
 * Compare the current snapshot against the previous one. `resolved` means the
 * finding was detected previously but is no longer detected now.
 */
export function diffSnapshots(current: ScanSnapshot, previous: ScanSnapshot | null): ScanDiff {
  const currentMap = new Map(current.detected.map((e) => [e.fp, e]));
  if (!previous) {
    return {
      newFindings: [...current.detected].sort(bySeverity),
      resolved: [],
      persisting: [],
    };
  }
  const previousMap = new Map(previous.detected.map((e) => [e.fp, e]));
  const newFindings: SnapshotEntry[] = [];
  const persisting: SnapshotEntry[] = [];
  for (const [fp, entry] of currentMap) {
    if (previousMap.has(fp)) persisting.push(entry);
    else newFindings.push(entry);
  }
  const resolved: SnapshotEntry[] = [];
  for (const [fp, entry] of previousMap) {
    if (!currentMap.has(fp)) resolved.push(entry);
  }
  return {
    newFindings: newFindings.sort(bySeverity),
    resolved: resolved.sort(bySeverity),
    persisting: persisting.sort(bySeverity),
  };
}