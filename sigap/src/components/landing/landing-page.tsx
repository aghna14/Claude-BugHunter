"use client";

import {
  PortalExperience,
  type LandingStats,
} from "@/components/landing/portal-experience";

export type { LandingStats };

/**
 * Public landing page.
 *
 * The whole experience lives inside one full-screen Three.js room: the gate
 * opens, the camera walks into the "Ruang Izin", and every piece of data, the
 * services and the public verification form are part of that in-room HUD. There
 * is deliberately nothing to scroll to — the room itself is the page.
 */
export function LandingPage({ stats }: { stats: LandingStats }) {
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#05060d] text-white antialiased">
      <PortalExperience stats={stats} />
    </div>
  );
}
