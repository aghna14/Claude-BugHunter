"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession, getSessionUser, revokeUserSessions } from "@/lib/auth";
import { getClientIp } from "@/lib/request-ip";
import {
  checkLoginGate,
  clearAccountFailures,
  recordFailedLogin,
  recordLoginAttempt,
} from "@/lib/login-attempts";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Email wajib diisi").email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export type LoginState = { error?: string; email?: string };

/**
 * A real bcrypt hash (cost 10) compared against when the account does not
 * exist, so a nonexistent email costs the same as a wrong password and cannot
 * be told apart by response timing.
 */
const DUMMY_PASSWORD_HASH = "$2b$10$HRyYisn8ZWv65R8wgQ0DAuvAF77mzrhmXthzmzNGYWm7S.AFhHEDq";

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const raw = {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid", email: raw.email };
  }

  const identifier = parsed.data.email.toLowerCase();
  const ip = await getClientIp();

  // Rate limit before doing any expensive work. Blocked attempts are not
  // recorded, so they cannot extend the lock indefinitely.
  const gate = await checkLoginGate(identifier, ip);
  if (!gate.allowed) {
    return {
      error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${gate.retryAfterMin} menit.`,
      email: raw.email,
    };
  }

  const user = await prisma.user.findUnique({ where: { email: identifier } });
  const passwordOk = await bcrypt.compare(
    parsed.data.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  // Single generic message for "no such account" and "wrong password".
  if (!user || !passwordOk) {
    await recordFailedLogin(identifier, ip, user?.id ?? null);
    return { error: "Email atau password salah.", email: raw.email };
  }

  // Only reveal account state once the password is proven correct, so an
  // attacker cannot enumerate disabled accounts.
  if (!user.isActive) {
    await recordFailedLogin(identifier, ip, user.id);
    return { error: "Akun Anda telah dinonaktifkan. Hubungi administrator.", email: raw.email };
  }

  await clearAccountFailures(identifier);
  await recordLoginAttempt(identifier, ip, true);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activityLog.create({
    data: { action: "Login", detail: `${user.name} masuk ke portal LINMAS`, userId: user.id, icon: "log-in", entity: "auth" },
  });

  await createSession(user.id, user.tokenVersion);
  redirect("/");
}

export async function logoutAction() {
  const user = await getSessionUser();
  if (user) {
    await prisma.activityLog.create({
      data: { action: "Logout", detail: `${user.name} keluar dari portal`, userId: user.id, icon: "log-out", entity: "auth" },
    });
    // Revoke server-side so the JWT cannot be replayed after logout.
    await revokeUserSessions(user.id);
  }
  await destroySession();
  redirect("/login");
}
