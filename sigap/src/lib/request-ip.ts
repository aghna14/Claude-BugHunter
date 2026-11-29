import "server-only";

import { headers } from "next/headers";

/**
 * Best-effort client IP for rate limiting.
 *
 * Prefer `X-Real-IP`, which the reverse proxy (see deploy/nginx) overwrites with
 * the actual peer address and cannot be spoofed by the client. Fall back to the
 * *last* `X-Forwarded-For` hop: `$proxy_add_x_forwarded_for` appends the real
 * client address, while earlier hops may be attacker-supplied.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();

  const realIp = h.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1]!;
  }

  return "unknown";
}
