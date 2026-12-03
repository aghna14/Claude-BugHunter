import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getSessionSecret, SESSION_COOKIE as COOKIE_NAME } from "@/lib/session";
import { needsTwoFactorEnrollment } from "@/lib/two-factor-policy";

const secret = getSessionSecret();

export type SessionUser = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

async function loadUser(id: string) {
  return prisma.user.findUnique({ where: { id }, include: { opd: true } });
}

/**
 * Issues a session token. `tokenVersion` is embedded so the token can be
 * revoked server-side (logout, password change, deactivation) by bumping the
 * user's counter — the old token's `tv` then no longer matches.
 */
export async function createSession(userId: string, tokenVersion = 0) {
  const token = await new SignJWT({ uid: userId, tv: tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE_NAME);
}

export const getSessionUser = cache(async () => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    const uid = payload.uid as string;
    if (!uid) return null;
    const user = await loadUser(uid);
    if (!user || !user.isActive) return null;
    // Server-side revocation: a token is only valid while its embedded version
    // matches the user's current counter. Tokens issued before this field
    // existed have no `tv` and are treated as version 0.
    if (Number(payload.tv ?? 0) !== user.tokenVersion) return null;
    // Privileged roles without 2FA are only "half" authenticated: no session is
    // honoured for them, so both pages and API routes fail closed. They are sent
    // through the forced-enrolment flow instead.
    if (needsTwoFactorEnrollment(user)) return null;
    return user;
  } catch {
    return null;
  }
});

/**
 * Revokes every outstanding session for a user by incrementing their token
 * version. Returns the new version so the caller can immediately re-issue a
 * token for the current device if desired.
 */
export async function revokeUserSessions(userId: string) {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
    select: { tokenVersion: true },
  });
  return updated.tokenVersion;
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") redirect("/");
  return user;
}

export async function requireStaff() {
  const user = await requireUser();
  if (user.role === "OPD") redirect("/");
  return user;
}

/** Super Admin only (scanner configuration, platform-wide controls). */
export async function requireSuperAdmin() {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN") redirect("/");
  return user;
}

export function isStaff(role: string) {
  return role === "SUPER_ADMIN" || role === "ADMIN" || role === "AUDITOR";
}

export function canManage(role: string) {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export async function verifySessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = COOKIE_NAME;