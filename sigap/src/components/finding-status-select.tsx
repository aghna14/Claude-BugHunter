"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { updateVulnerabilityStatus } from "@/app/actions/vulnerabilities";
import { VULN_STATUS_META } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Inline status control for a finding row. Submits the existing
 * updateVulnerabilityStatus server action as soon as the auditor picks a new
 * status, so triage can happen directly from the scan detail page.
 */
export function FindingStatusSelect({
  vulnId,
  status,
  redirectTo,
  className,
}: {
  vulnId: string;
  status: string;
  redirectTo: string;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const meta = VULN_STATUS_META[status] ?? VULN_STATUS_META.NEW;

  return (
    <form
      ref={formRef}
      action={updateVulnerabilityStatus}
      className={cn("inline-flex items-center gap-1.5", className)}
      onSubmit={() => setPending(true)}
    >
      <input type="hidden" name="id" value={vulnId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", meta.dot)} />
      <select
        name="status"
        defaultValue={status}
        disabled={pending}
        title="Ubah status temuan"
        aria-label="Ubah status temuan"
        onChange={(e) => {
          if (e.currentTarget.value === status) return;
          setPending(true);
          formRef.current?.requestSubmit();
        }}
        className="cursor-pointer rounded-md border border-line bg-surface py-1 pl-1.5 pr-6 text-[11px] font-medium text-fg transition-colors focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
      >
        {Object.entries(VULN_STATUS_META).map(([key, m]) => (
          <option key={key} value={key}>
            {m.label}
          </option>
        ))}
      </select>
      {pending && <Loader2 className="h-3 w-3 shrink-0 animate-spin text-muted" />}
    </form>
  );
}