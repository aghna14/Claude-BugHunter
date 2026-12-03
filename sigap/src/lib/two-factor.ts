import "server-only";

import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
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

/* -------------------------------------------------------------------------- */
/* Mandatory enrolment state                                                   */
/* -------------------------------------------------------------------------- */

/**
 * A privileged account that has proven its password but has no 2FA yet is not
 * fully signed in. Instead of a session it receives this short-lived "pending
 * enrolment" cookie that only the forced-setup page and its actions accept.
 * A real `linmas_session` is issued only after enrolment completes, so no
 * dashboard route and no API route can be reached in the meantime.
 */
export const PENDING_ENROLL_COOKIE = "linmas_2fa_enroll";
const PENDING_ENROLL_TTL_SECONDS = 20 * 60;

export async function createPendingEnrollment(userId: string, tokenVersion: number) {
  const token = await new SignJWT({ uid: userId, tv: tokenVersion, p: "enroll" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("20m")
    .sign(secret);

  (await cookies()).set(PENDING_ENROLL_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_ENROLL_TTL_SECONDS,
  });
}

export type PendingEnrollment = { userId: string; tokenVersion: number };

export async function readPendingEnrollment(): Promise<PendingEnrollment | null> {
  const token = (await cookies()).get(PENDING_ENROLL_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.p !== "enroll") return null;
    const userId = typeof payload.uid === "string" ? payload.uid : null;
    if (!userId) return null;
    return { userId, tokenVersion: Number(payload.tv ?? 0) };
  } catch {
    return null;
  }
}

export async function clearPendingEnrollment() {
  (await cookies()).delete(PENDING_ENROLL_COOKIE);
}

/* -------------------------------------------------------------------------- */
/* Recovery codes                                                              */
/* -------------------------------------------------------------------------- */

/** Unambiguous alphabet (no I/O/0/1) so codes are easy to type from paper. */
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RECOVERY_GROUP = 5;
const RECOVERY_GROUPS = 2;
const RECOVERY_COUNT = 10;

/** Dedicated HMAC key derived from the session secret. */
const RECOVERY_KEY = createHash("sha256")
  .update(Buffer.from(getSessionSecret()))
  .update("linmas-2fa-recovery-v1")
  .digest();

/** Uppercases and strips separators so "abcde-fghij" matches what was issued. */
export function normalizeRecoveryCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function recoveryDigest(code: string): string {
  return createHmac("sha256", RECOVERY_KEY).update(normalizeRecoveryCode(code)).digest("hex");
}

function randomRecoveryCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < RECOVERY_GROUPS; g += 1) {
    let group = "";
    for (let i = 0; i < RECOVERY_GROUP; i += 1) {
      group += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
    }
    groups.push(group);
  }
  return groups.join("-");
}

/**
 * Replaces every recovery code for the user with a fresh set and returns the
 * plaintext codes (the only time they exist outside a hash). Called at enrolment
 * and whenever the user regenerates them.
 */
export async function issueRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_COUNT }, () => randomRecoveryCode());
  await prisma.$transaction([
    prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } }),
    prisma.twoFactorRecoveryCode.createMany({
      data: codes.map((code) => ({ userId, codeHash: recoveryDigest(code) })),
    }),
  ]);
  return codes;
}

/** Consumes a single unused recovery code. Returns false when it does not match. */
export async function verifyAndConsumeRecoveryCode(userId: string, code: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < RECOVERY_GROUP * RECOVERY_GROUPS) return false;

  const match = await prisma.twoFactorRecoveryCode.findFirst({
    where: { userId, codeHash: recoveryDigest(normalized), usedAt: null },
    select: { id: true },
  });
  if (!match) return false;

  await prisma.twoFactorRecoveryCode.update({
    where: { id: match.id },
    data: { usedAt: new Date() },
  });
  return true;
}

export async function countUnusedRecoveryCodes(userId: string): Promise<number> {
  return prisma.twoFactorRecoveryCode.count({ where: { userId, usedAt: null } });
}

export async function clearRecoveryCodes(userId: string) {
  await prisma.twoFactorRecoveryCode.deleteMany({ where: { userId } });
}