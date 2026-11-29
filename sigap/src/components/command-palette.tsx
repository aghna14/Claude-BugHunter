"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Building2,
  Command,
  CornerDownLeft,
  Loader2,
  Search,
  ShieldAlert,
  Smartphone,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type SearchResult = { type: string; id: string; title: string; subtitle: string; href: string };

const quickLinks = [
  { label: "Dashboard keamanan", href: "/", icon: Command },
  { label: "Daftar kerentanan terbuka", href: "/vulnerabilities?status=NEW", icon: ShieldAlert },
  { label: "Pengajuan aplikasi baru", href: "/submissions", icon: Building2 },
  { label: "Sertifikat & watermark", href: "/certificates", icon: Award },
];

const typeIcon: Record<string, typeof ShieldAlert> = {
  Aplikasi: Smartphone,
  Kerentanan: ShieldAlert,
  Sertifikat: Award,
  OPD: Building2,
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const data = await res.json();
        setResults(data.results ?? []);
        setActive(0);
      } catch {
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open]);

  function go(href: string) {
    onClose();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const list = results.length > 0 ? results : quickLinks.map((q) => ({ href: q.href }));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % Math.max(1, list.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + list.length) % Math.max(1, list.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const href = results.length > 0 ? results[active]?.href : quickLinks[active]?.href;
      if (href) go(href);
    } else if (e.key === "Escape") {
      onClose();
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center p-4 pt-[12vh]">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div className="relative w-full max-w-xl animate-pop overflow-hidden rounded-2xl border border-line bg-card shadow-2xl" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari aplikasi, kerentanan, sertifikat, atau OPD…"
            className="h-8 w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted/70"
          />
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : <button onClick={onClose} className="rounded p-1 text-muted hover:text-fg"><X className="h-4 w-4" /></button>}
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <>
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Akses cepat</p>
              {quickLinks.map((q, i) => (
                <button
                  key={q.href}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(q.href)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                    active === i ? "bg-surface-2" : "hover:bg-surface-2/60",
                  )}
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface">
                    <q.icon className="h-3.5 w-3.5 text-accent" />
                  </span>
                  <span className="flex-1 text-sm font-medium">{q.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                </button>
              ))}
            </>
          ) : results.length === 0 && !loading ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium">Tidak ada hasil untuk “{query}”</p>
              <p className="mt-1 text-xs text-muted">Coba kata kunci lain seperti nama aplikasi atau kode temuan.</p>
            </div>
          ) : (
            <>
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Hasil pencarian</p>
              {results.map((r, i) => {
                const Icon = typeIcon[r.type] ?? Search;
                return (
                  <button
                    key={`${r.type}-${r.id}`}
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r.href)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                      active === i ? "bg-surface-2" : "hover:bg-surface-2/60",
                    )}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface">
                      <Icon className="h-3.5 w-3.5 text-accent" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.title}</span>
                      <span className="block truncate text-[11px] text-muted">{r.subtitle}</span>
                    </span>
                    <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                      {r.type}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[10px] text-muted">
          <span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigasi</span>
          <span className="flex items-center gap-1"><CornerDownLeft className="h-3 w-3" /> buka</span>
          <span className="flex items-center gap-1"><kbd className="kbd">esc</kbd> tutup</span>
        </div>
      </div>
    </div>
  );
}