import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-indigo-500/30",
        className ?? "h-9 w-9",
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[58%] w-[58%] text-white" aria-hidden>
        <path
          d="M12 2.6l7.4 3.1v5.1c0 4.9-3.1 8.6-7.4 10.6-4.3-2-7.4-5.7-7.4-10.6V5.7L12 2.6z"
          fill="currentColor"
          opacity="0.96"
        />
        <path
          d="M8.9 11.9l2.1 2.1 4.2-4.5"
          stroke="#4f46e5"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/25" />
    </div>
  );
}

export function Brand({
  compact = false,
  className,
  subtitle = true,
}: {
  compact?: boolean;
  className?: string;
  subtitle?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <LogoMark className={compact ? "h-9 w-9" : "h-10 w-10"} />
      <div className="leading-tight">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[17px] font-bold tracking-tight text-fg">SIGAP</span>
          <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-accent">
            Ciamis
          </span>
        </div>
        {subtitle && (
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
            Keamanan Aplikasi OPD
          </div>
        )}
      </div>
    </div>
  );
}