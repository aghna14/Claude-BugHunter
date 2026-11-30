/**
 * Session primitives shared between the Node runtime (`src/lib/auth.ts`) and the
 * edge middleware (`proxy.ts`). Kept dependency-free (no `server-only`, no Node
 * built-ins) so both runtimes can import it.
 */

export const SESSION_COOKIE = "linmas_session";

/** Only ever used outside production; production requires a real secret. */
const DEV_FALLBACK = "linmas-dev-secret";

/**
 * Returns the HMAC key used to sign/verify session tokens.
 *
 * In production `SESSION_SECRET` is mandatory. A missing or too-short value
 * throws at boot instead of silently signing tokens with a guessable default
 * (which would let anyone forge a session).
 */
export function getSessionSecret(): Uint8Array {
  const raw = process.env.SESSION_SECRET?.trim();
  if (raw && raw.length >= 16) return new TextEncoder().encode(raw);

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET wajib diisi (minimal 16 karakter acak) pada lingkungan produksi.",
    );
  }

  return new TextEncoder().encode(DEV_FALLBACK);
}
