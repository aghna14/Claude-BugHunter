"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Flash() {
  const params = useSearchParams();
  const pathname = usePathname();
  const ok = params.get("ok");
  const err = params.get("err");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ok && !err) return;
    setVisible(true);
    const timer = setTimeout(() => {
      setVisible(false);
      const url = new URL(window.location.href);
      url.searchParams.delete("ok");
      url.searchParams.delete("err");
      window.history.replaceState({}, "", url.toString());
    }, 6000);
    return () => clearTimeout(timer);
  }, [ok, err, pathname]);

  if (!visible || (!ok && !err)) return null;

  const isError = Boolean(err);
  const Icon = isError ? XCircle : ok?.toLowerCase().includes("dihapus") ? AlertTriangle : CheckCircle2;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[120] animate-fade-up">
      <div
        className={cn(
          "pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur",
          isError
            ? "border-rose-500/30 bg-rose-500/10 text-rose-500 dark:text-rose-300"
            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
        )}
      >
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="text-sm font-medium">{isError ? err : ok}</p>
        <button type="button" onClick={() => setVisible(false)} className="ml-1 rounded p-0.5 opacity-60 hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}