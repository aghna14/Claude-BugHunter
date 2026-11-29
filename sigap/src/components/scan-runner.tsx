"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Play, RotateCw, TriangleAlert } from "lucide-react";

type ScanStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED";

export function ScanRunner({
  jobId,
  initialStatus,
  initialFindings,
}: {
  jobId: string;
  initialStatus: ScanStatus;
  initialFindings: number;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<ScanStatus>(initialStatus);
  const [log, setLog] = useState("");
  const [findings, setFindings] = useState(initialFindings);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const startedRef = useRef(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logRef = useRef<HTMLPreElement>(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
  };

  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/scans/${jobId}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal memuat status pemindaian.");
      const data = await res.json();
      const next = (data.status ?? "RUNNING") as ScanStatus;
      setStatus(next);
      setLog(data.log ?? "");
      setFindings(data.findingsCount ?? 0);
      setError(data.error ?? null);
      if (next === "DONE" || next === "FAILED" || next === "CANCELLED") {
        if (next === "DONE") router.refresh();
        return;
      }
      pollRef.current = setTimeout(poll, 1500);
    } catch (e) {
      setError((e as Error).message);
      pollRef.current = setTimeout(poll, 2500);
    }
  }, [jobId, router]);

  const start = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/scans/${jobId}/run`, { method: "POST" });
      if (res.status === 401) {
        setError("Sesi berakhir. Muat ulang halaman lalu login kembali.");
        startedRef.current = false;
        setBusy(false);
        return;
      }
      if (res.status === 403) {
        setError("Anda tidak memiliki izin menjalankan pemindaian.");
        startedRef.current = false;
        setBusy(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.status) setStatus(data.status as ScanStatus);
      setBusy(false);
      stopPolling();
      pollRef.current = setTimeout(poll, 700);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      startedRef.current = false;
    }
  }, [jobId, poll]);

  useEffect(() => {
    if (initialStatus === "QUEUED") {
      void start();
    } else if (initialStatus === "RUNNING") {
      startedRef.current = true;
      pollRef.current = setTimeout(poll, 600);
    }
    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStatus]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  const active = status === "QUEUED" || status === "RUNNING";
  const showRetry = status === "FAILED" || status === "CANCELLED";

  if (!active && !showRetry && !error) return null;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {active ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
              {status === "QUEUED" ? "Menyiapkan pemindaian…" : "Pemindaian berjalan…"}
            </>
          ) : status === "DONE" ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Pemindaian selesai
            </>
          ) : (
            <>
              <TriangleAlert className="h-3.5 w-3.5 text-rose-500" /> Pemindaian gagal
            </>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <span>{findings} temuan tersimpan</span>
          {showRetry && (
            <button
              type="button"
              className="btn-outline btn-sm"
              disabled={busy}
              onClick={() => {
                startedRef.current = false;
                setStatus("QUEUED");
                void start();
              }}
            >
              <RotateCw className="h-3.5 w-3.5" /> Ulangi
            </button>
          )}
          {status === "CANCELLED" && (
            <button
              type="button"
              className="btn-outline btn-sm"
              disabled={busy}
              onClick={() => {
                startedRef.current = false;
                setStatus("QUEUED");
                void start();
              }}
            >
              <Play className="h-3.5 w-3.5" /> Jalankan
            </button>
          )}
        </div>
      </div>

      {active && (
        <div className="h-1 w-full overflow-hidden bg-surface-2">
          <div className="animate-scanbar h-full w-1/3 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500" />
        </div>
      )}

      {error && (
        <div className="border-b border-line bg-rose-500/[0.06] px-4 py-2.5 text-[11px] text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {log && (
        <pre
          ref={logRef}
          className="max-h-56 overflow-auto bg-[#080b12] px-4 py-3 font-mono text-[10.5px] leading-relaxed text-slate-300"
        >
          {log}
        </pre>
      )}
    </div>
  );
}