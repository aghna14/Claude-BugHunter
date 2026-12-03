import React from "react";
import { Defs, LinearGradient, Path, Stop, Svg } from "@react-pdf/renderer";
import {
  BRAND_GATE_ARCH_PATH,
  BRAND_GATE_BASE_PATH,
  BRAND_GATE_CHECK_PATH,
  BRAND_LOGO_INK,
  BRAND_LOGO_VIEWBOX,
  BRAND_PDF_GRADIENT_ID,
  BRAND_PDF_GRADIENT_SOFT_ID,
  BRAND_SHIELD_PATH,
} from "@/lib/brand-logo";

/**
 * Vector LINMAS logo for PDF documents — the same shield/gate glyph used on
 * screen, drawn with react-pdf's SVG primitives so it stays crisp at any size
 * and needs no raster asset. Used by the report header (`@/lib/pdf/documents`).
 */
export function PdfBrandLogo({ size = 26 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox={BRAND_LOGO_VIEWBOX}>
      <Defs>
        <LinearGradient id={BRAND_PDF_GRADIENT_ID} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#6366f1" />
          <Stop offset="0.5" stopColor="#8b5cf6" />
          <Stop offset="1" stopColor="#d946ef" />
        </LinearGradient>
        <LinearGradient id={BRAND_PDF_GRADIENT_SOFT_ID} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.24} />
          <Stop offset="0.55" stopColor="#ffffff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={BRAND_SHIELD_PATH} fill={`url(#${BRAND_PDF_GRADIENT_ID})`} />
      <Path d={BRAND_SHIELD_PATH} fill={`url(#${BRAND_PDF_GRADIENT_SOFT_ID})`} />
      <Path
        d={BRAND_GATE_ARCH_PATH}
        fill="none"
        stroke="#ffffff"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      <Path
        d={BRAND_GATE_BASE_PATH}
        fill="none"
        stroke="#ffffff"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      <Path
        d={BRAND_GATE_CHECK_PATH}
        fill="none"
        stroke={BRAND_LOGO_INK}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
