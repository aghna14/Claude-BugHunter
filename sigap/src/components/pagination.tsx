import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  totalPages,
  basePath,
  params,
}: {
  page: number;
  totalPages: number;
  basePath: string;
  params?: Record<string, string | undefined>;
}) {
  if (totalPages <= 1) return null;

  const build = (p: number) => {
    const sp = new URLSearchParams();
    Object.entries(params ?? {}).forEach(([k, v]) => {
      if (v) sp.set(k, v);
    });
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const pages: number[] = [];
  const start = Math.max(1, Math.min(page - 1, totalPages - 2));
  for (let i = start; i <= Math.min(totalPages, start + 2); i++) pages.push(i);

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <p className="text-xs text-muted">
        Halaman <span className="font-semibold text-fg">{page}</span> dari {totalPages}
      </p>
      <div className="flex items-center gap-1">
        <Link
          href={build(Math.max(1, page - 1))}
          aria-disabled={page <= 1}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-surface-2 hover:text-fg",
            page <= 1 && "pointer-events-none opacity-40",
          )}
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        {pages.map((p) => (
          <Link
            key={p}
            href={build(p)}
            className={cn(
              "grid h-8 min-w-8 place-items-center rounded-lg border px-2 text-xs font-medium transition-colors",
              p === page
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            {p}
          </Link>
        ))}
        <Link
          href={build(Math.min(totalPages, page + 1))}
          aria-disabled={page >= totalPages}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-surface-2 hover:text-fg",
            page >= totalPages && "pointer-events-none opacity-40",
          )}
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}