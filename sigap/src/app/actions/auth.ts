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
import {
  checkOtpGate,
  clearOtpFailures,
  clearPendingEnrollment,
  clearPendingTwoFactor,
  createPendingEnrollment,
  createPendingTwoFactor,
  normalizeRecoveryCode,
  readPendingEnrollment,
  readPendingTwoFactor,
  recordOtpFailure,
  verifyAndConsumeRecoveryCode,
} from "@/lib/two-factor";
import { verifyTotp } from "@/lib/totp";
import { verifyCaptcha } from "@/lib/captcha";
import { isTwoFactorRequired } from "@/lib/two-factor-policy";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Email wajib diisi").email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export type LoginState = { error?: string; email?: string; twoFactor?: boolean };
export type TwoFactorState = { error?: string; email?: string; expired?: boolean };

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

  // Anti-bot gate. Must pass before the password is even compared, and cannot
  // be skipped by removing the fields from the request (fails closed).
  const captcha = await verifyCaptcha(
    String(formData.get("captchaToken") ?? ""),
    String(formData.get("captchaAnswer") ?? ""),
    ip,
  );
  if (!captcha.ok) {
    return {
      error:
        captcha.reason === "throttled"
          ? `Terlalu banyak percobaan verifikasi anti-bot. Coba lagi dalam ${captcha.retryAfterMin} menit.`
          : "Kode verifikasi anti-bot salah atau kedaluwarsa. Silakan coba lagi.",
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

  // Credentials are proven correct from here on. If the account has 2FA
  // enabled we stop before issuing a session: a short-lived pending cookie is
  // set and the UI switches to the OTP step. No dashboard route can be reached
  // because `linmas_session` is not created until the TOTP is verified.
  await clearAccountFailures(identifier);

  // Privileged roles (Super Admin, Administrator, Auditor) must enrol before a
  // session is granted. They receive a short-lived pending-enrolment cookie and
  // are sent to the setup page; no dashboard or API route is reachable until 2FA
  // is active (the session guard refuses such accounts too).
  if (!user.twoFactorEnabled && isTwoFactorRequired(user.role)) {
    await createPendingEnrollment(user.id, user.tokenVersion);
    await recordLoginAttempt(identifier, ip, true);
    await prisma.activityLog.create({
      data: {
        action: "Verifikasi 2FA diperlukan",
        detail: `${user.name} diarahkan mengaktifkan verifikasi dua langkah`,
        userId: user.id,
        icon: "shield-alert",
        entity: "auth",
      },
    });
    redirect("/force-2fa");
  }

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    await createPendingTwoFactor(user.id, user.tokenVersion);
    return { twoFactor: true, email: user.email };
  }

  await recordLoginAttempt(identifier, ip, true);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activityLog.create({
    data: { action: "Login", detail: `${user.name} masuk ke portal LINMAS`, userId: user.id, icon: "log-in", entity: "auth" },
  });

  await createSession(user.id, user.tokenVersion);
  redirect("/");
}

/**
 * Second factor: verifies the 6-digit TOTP code entirely on the server before
 * a real session is issued. Failures are rate-limited independently of the
 * password gate so a stolen password cannot be used to brute-force the OTP.
 */
export async function verifyTwoFactorAction(
  _prev: TwoFactorState,
  formData: FormData,
): Promise<TwoFactorState> {
  const code = String(formData.get("code") ?? "").trim();
  // A 6-digit numeric code is a TOTP; anything else is treated as a recovery
  // code (letters/dashes), so the same step supports both.
  const isTotp = /^\d{6}$/.test(code);

  const pending = await readPendingTwoFactor();
  if (!pending) {
    return { error: "Sesi verifikasi kedaluwarsa. Silakan masuk kembali.", expired: true };
  }

  if (!isTotp && normalizeRecoveryCode(code).length < 10) {
    return {
      error: "Masukkan 6 digit kode authenticator, atau kode pemulihan Anda.",
      expired: false,
    };
  }

  const ip = await getClientIp();
  const gate = await checkOtpGate(pending.userId);
  if (!gate.allowed) {
    await clearPendingTwoFactor();
    return {
      error: `Terlalu banyak percobaan kode. Silakan masuk kembali dalam ${gate.retryAfterMin} menit.`,
      expired: true,
    };
  }

  const user = await prisma.user.findUnique({ where: { id: pending.userId } });
  if (
    !user ||
    !user.isActive ||
    user.tokenVersion !== pending.tokenVersion ||
    !user.twoFactorEnabled ||
    !user.twoFactorSecret
  ) {
    await clearPendingTwoFactor();
    return { error: "Sesi verifikasi tidak valid. Silakan masuk kembali.", expired: true };
  }

  let verified = false;
  let usedRecoveryCode = false;
  if (isTotp) {
    verified = verifyTotp(user.twoFactorSecret, code);
  } else {
    verified = await verifyAndConsumeRecoveryCode(user.id, code);
    usedRecoveryCode = verified;
  }

  if (!verified) {
    await recordOtpFailure(user.id, ip);
    const after = await checkOtpGate(user.id);
    if (!after.allowed) {
      await clearPendingTwoFactor();
      return {
        error: `Terlalu banyak percobaan kode. Silakan masuk kembali dalam ${after.retryAfterMin} menit.`,
        expired: true,
      };
    }
    return { error: "Kode verifikasi salah atau sudah kedaluwarsa. Coba lagi.", email: user.email };
  }

  const identifier = user.email.toLowerCase();
  await clearOtpFailures(user.id);
  await clearPendingTwoFactor();
  await recordLoginAttempt(identifier, ip, true);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activityLog.create({
    data: {
      action: "Login",
      detail: `${user.name} masuk ke portal LINMAS (verifikasi 2FA${
        usedRecoveryCode ? " · kode pemulihan" : ""
      })`,
      userId: user.id,
      icon: usedRecoveryCode ? "key-round" : "log-in",
      entity: "auth",
    },
  });

  await createSession(user.id, user.tokenVersion);
  redirect("/");
}

/** Cancels the OTP step (back to the credentials form) and drops pending state. */
export async function abortTwoFactorAction() {
  await clearPendingTwoFactor();
}

/** Cancels the forced 2FA enrolment step and returns to the login form. */
export async function abortPendingEnrollmentAction() {
  await clearPendingEnrollment();
  redirect("/login");
}

/**
 * Final step of forced enrolment: the user has enrolled and saved their
 * recovery codes, so we now exchange the pending-enrolment cookie for a real
 * session and send them to the dashboard. Only reached once 2FA is enabled, so
 * the freshly issued session satisfies the privileged-role requirement.
 */
export async function completePendingEnrollmentAction() {
  const pending = await readPendingEnrollment();
  if (!pending) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: pending.userId } });
  if (
    !user ||
    !user.isActive ||
    user.tokenVersion !== pending.tokenVersion ||
    !user.twoFactorEnabled
  ) {
    await clearPendingEnrollment();
    redirect("/login");
  }

  await clearPendingEnrollment();
  await createSession(user.id, user.tokenVersion);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.activityLog.create({
    data: {
      action: "Login",
      detail: `${user.name} masuk ke portal LINMAS (aktivasi 2FA wajib)`,
      userId: user.id,
      icon: "log-in",
      entity: "auth",
    },
  });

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
