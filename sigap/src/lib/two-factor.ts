import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getSessionSecret } from "@/lib/session";

/**
 * Short-lived "half-authenticated" state used between a correct password and a
 * correct TOTP code.
 *
 * It is deliberately stored in its own cookie (not `linmas_session`) and signed
 * with a purpose claim, so it can never be accepted as a session by
 * `getSessionUser()` or the edge proxy. No dashboard route is reachable until
 * the OTP is verified and a real session is issued.
 */
export const PENDING_2FA_COOKIE = "linmas_2fa_pending";
const PENDING_2FA_TTL_SECONDS = 5 * 60;

const secret = getSessionSecret();

export async function createPendingTwoFactor(userId: string, tokenVersion: number) {
  const token = await new SignJWT({ uid: userId, tv: tokenVersion, p: "2fa" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret);

  (await cookies()).set(PENDING_2FA_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_2FA_TTL_SECONDS,
  });
}

export type PendingTwoFactor = { userId: string; tokenVersion: number };

export async function readPendingTwoFactor(): Promise<PendingTwoFactor | null> {
  const token = (await cookies()).get(PENDING_2FA_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.p !== "2fa") return null;
    const userId = typeof payload.uid === "string" ? payload.uid : null;
    if (!userId) return null;
    return { userId, tokenVersion: Number(payload.tv ?? 0) };
  } catch {
    return null;
  }
}

export async function clearPendingTwoFactor() {
  (await cookies()).delete(PENDING_2FA_COOKIE);
}

/* -------------------------------------------------------------------------- */
/* OTP brute-force protection                                                  */
/* -------------------------------------------------------------------------- */

/** Rolling window for failed OTP codes. */
const OTP_WINDOW_MS = 10 * 60 * 1000;
/** Wrong codes allowed per account within the window before the pending state is dropped. */
const MAX_OTP_FAILURES = 5;

const otpIdentifier = (userId: string) => `2fa:${userId}`;
const otpWindowStart = () => new Date(Date.now() - OTP_WINDOW_MS);

export type OtpGate =
  | { allowed: true }
  | { allowed: false; retryAfterMin: number };

export async function checkOtpGate(userId: string): Promise<OtpGate> {
  const identifier = otpIdentifier(userId);
  const since = otpWindowStart();
  const failures = await prisma.loginAttempt.count({
    where: { identifier, success: false, createdAt: { gte: since } },
  });
  if (failures < MAX_OTP_FAILURES) return { allowed: true };

  const last = await prisma.loginAttempt.findFirst({
    where: { identifier, success: false },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const retryAfterMin = Math.max(
    1,
    Math.ceil(((last?.createdAt.getTime() ?? Date.now()) + OTP_WINDOW_MS - Date.now()) / 60000),
  );
  return { allowed: false, retryAfterMin };
}

export async function recordOtpFailure(userId: string, ip: string) {
  await prisma.loginAttempt.create({
    data: { identifier: otpIdentifier(userId), ip, success: false },
  });
  // Opportunistic retention prune, mirroring the login attempt store.
  await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
}

export async function clearOtpFailures(userId: string) {
  await prisma.loginAttempt.deleteMany({
    where: { identifier: otpIdentifier(userId), success: false },
  });
}