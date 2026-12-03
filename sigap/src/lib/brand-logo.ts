/**
 * Single source of truth for the LINMAS logo geometry.
 *
 * LINMAS is the "Sistem Informasi Gerbang Aplikasi & Pengamanan", so the mark
 * is a shield (pengamanan) holding a gate/portal (gerbang) with a check
 * (verified/aman). The exact same paths are shared by the on-screen React
 * component (`@/components/brand`) and the PDF renderer
 * (`@/lib/pdf/brand-logo`) so the identity stays consistent everywhere.
 *
 * Plain string/number exports only — no JSX — so this file is safe to import
 * from both DOM and react-pdf (server) code.
 */
export const BRAND_LOGO_VIEWBOX = "0 0 24 24";

/** Shield silhouette that doubles as the gradient tile. */
export const BRAND_SHIELD_PATH =
  "M12 1.4l8.75 3.63v6.05c0 5.72-3.72 10.16-8.75 12.42C6.97 21.24 3.25 16.8 3.25 11.08V5.03z";

/** Gate/portal arch drawn in white inside the shield. */
export const BRAND_GATE_ARCH_PATH = "M8.85 16.05v-3.6a3.15 3.15 0 0 1 6.3 0v3.6";
/** Ground line completing the gate opening. */
export const BRAND_GATE_BASE_PATH = "M7.95 16.05h8.1";
/** Check inside the gate — "verified / secured". */
export const BRAND_GATE_CHECK_PATH = "M10.55 13.15l1.2 1.2 2.2-2.45";

export const BRAND_GRADIENT_STOPS = [
  { offset: "0", color: "#6366f1" },
  { offset: "0.5", color: "#8b5cf6" },
  { offset: "1", color: "#d946ef" },
] as const;

/** Deep ink used for the gate's check so it reads against the gradient. */
export const BRAND_LOGO_INK = "#0b1020";

/** Fixed ids for the inline SVG gradients (identical across instances). */
export const BRAND_GRADIENT_ID = "linmas-logo-grad";
export const BRAND_GRADIENT_SOFT_ID = "linmas-logo-soft";
export const BRAND_PDF_GRADIENT_ID = "linmas-pdf-logo-grad";
export const BRAND_PDF_GRADIENT_SOFT_ID = "linmas-pdf-logo-soft";
