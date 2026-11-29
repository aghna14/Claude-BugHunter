export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";

export type Finding = {
  /** Stable identifier used to de-duplicate findings across scans (per application). */
  fingerprint: string;
  title: string;
  /** OWASP Top 10 category label (must match src/lib/constants OWASP_CATEGORIES). */
  category: string;
  cwe?: string;
  cvss?: number;
  severity: Severity;
  surface?: string;
  description?: string;
  impact?: string;
  evidence?: string;
  remediation?: string;
  reference?: string;
  tags?: string[];
};

export type ScanTarget = {
  url: string;
  host: string;
};

export type ScanProfile = "PASSIVE" | "STANDARD" | "DEEP";

export type ScanRunResult = {
  findings: Finding[];
  log: string[];
  engines: string[];
  durationMs: number;
};

export type SeverityCounts = Record<Severity, number>;

export function emptySeverityCounts(): SeverityCounts {
  return { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
}
