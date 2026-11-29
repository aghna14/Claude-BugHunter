import { cn } from "@/lib/utils";
import {
  APP_STATUS_META,
  ASSESSMENT_STATUS_META,
  ROLE_META,
  SCAN_STATUS_META,
  SEVERITY_META,
  VULN_STATUS_META,
} from "@/lib/constants";

export function SeverityBadge({ value, className, dot = true }: { value: string; className?: string; dot?: boolean }) {
  const meta = SEVERITY_META[value] ?? SEVERITY_META.INFO;
  return (
    <span className={cn("badge", meta.className, className)}>
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />}
      {meta.label}
    </span>
  );
}

export function VulnStatusBadge({ value, className }: { value: string; className?: string }) {
  const meta = VULN_STATUS_META[value] ?? VULN_STATUS_META.NEW;
  return (
    <span className={cn("badge", meta.className, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function AppStatusBadge({ value, className }: { value: string; className?: string }) {
  const meta = APP_STATUS_META[value] ?? APP_STATUS_META.DRAFT;
  return (
    <span className={cn("badge", meta.className, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function AssessmentStatusBadge({ value, className }: { value: string; className?: string }) {
  const meta = ASSESSMENT_STATUS_META[value] ?? ASSESSMENT_STATUS_META.PLANNING;
  return (
    <span className={cn("badge", meta.className, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function ScanStatusBadge({ value, className }: { value: string; className?: string }) {
  const meta = SCAN_STATUS_META[value] ?? SCAN_STATUS_META.QUEUED;
  return (
    <span className={cn("badge", meta.className, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ value, className }: { value: string; className?: string }) {
  const meta = ROLE_META[value] ?? ROLE_META.OPD;
  return <span className={cn("badge", meta.className, className)}>{meta.label}</span>;
}

export function CountPill({ count, tone = "default" }: { count: number; tone?: "default" | "danger" | "accent" }) {
  const styles =
    tone === "danger"
      ? "bg-rose-500/15 text-rose-500 dark:text-rose-400"
      : tone === "accent"
        ? "bg-indigo-500/15 text-indigo-500 dark:text-indigo-400"
        : "bg-surface-2 text-muted";
  return <span className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold", styles)}>{count}</span>;
}