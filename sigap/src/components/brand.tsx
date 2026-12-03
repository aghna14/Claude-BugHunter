import { cn } from "@/lib/utils";
import {
  BRAND_GATE_ARCH_PATH,
  BRAND_GATE_BASE_PATH,
  BRAND_GATE_CHECK_PATH,
  BRAND_GRADIENT_ID,
  BRAND_GRADIENT_SOFT_ID,
  BRAND_GRADIENT_STOPS,
  BRAND_LOGO_INK,
  BRAND_LOGO_VIEWBOX,
  BRAND_SHIELD_PATH,
} from "@/lib/brand-logo";

/**
 * LINMAS logo mark — a gradient shield holding a gate with a check
 * (Gerbang Aplikasi & Pengamanan). The shield silhouette is the tile itself, so
 * the mark reads as a solid emblem at any size, from the 32px header to the
 * 26px report header.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={BRAND_LOGO_VIEWBOX}
      className={cn("shrink-0 drop-shadow-sm", className ?? "h-9 w-9")}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={BRAND_GRADIENT_ID} x1="0" y1="0" x2="1" y2="1">
          {BRAND_GRADIENT_STOPS.map((stop) => (
            <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
          ))}
        </linearGradient>
        {/* Soft top-light so the emblem reads as a solid tile, not a flat blob. */}
        <linearGradient id={BRAND_GRADIENT_SOFT_ID} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.24" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={BRAND_SHIELD_PATH} fill={`url(#${BRAND_GRADIENT_ID})`} />
      <path d={BRAND_SHIELD_PATH} fill={`url(#${BRAND_GRADIENT_SOFT_ID})`} />
      <path
        d={BRAND_SHIELD_PATH}
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.2"
        strokeWidth="0.9"
      />
      <path
        d={BRAND_GATE_ARCH_PATH}
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d={BRAND_GATE_BASE_PATH}
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d={BRAND_GATE_CHECK_PATH}
        fill="none"
        stroke={BRAND_LOGO_INK}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
          <span className="text-[17px] font-bold tracking-tight text-fg">LINMAS</span>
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