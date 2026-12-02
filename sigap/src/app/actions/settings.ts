"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { createSession, requireUser, revokeUserSessions } from "@/lib/auth";
import { buildOtpauthUri, generateTotpSecret, verifyTotp } from "@/lib/totp";

const profileSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  phone: z.string().optional(),
  jobTitle: z.string().optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Password saat ini wajib diisi"),
    newPassword: z.string().min(8, "Password baru minimal 8 karakter"),
    confirmPassword: z.string().min(8, "Konfirmasi password wajib diisi"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

export async function updateProfile(formData: FormData) {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/settings?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  const emailTaken = await prisma.user.findFirst({
    where: { email: data.email.toLowerCase(), NOT: { id: user.id } },
  });
  if (emailTaken) redirect(`/settings?err=${encodeURIComponent("Email sudah digunakan pengguna lain")}`);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone || null,
      jobTitle: data.jobTitle || null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Profil diperbarui",
      detail: `${data.name} memperbarui data profil`,
      userId: user.id,
      icon: "user",
      entity: "user",
      entityId: user.id,
    },
  });

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  redirect("/settings?ok=Profil berhasil diperbarui");
}

export async function changePassword(formData: FormData) {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/settings?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!stored) redirect("/settings?err=Pengguna tidak ditemukan");

  const valid = await bcrypt.compare(data.currentPassword, stored.passwordHash);
  if (!valid) redirect(`/settings?err=${encodeURIComponent("Password saat ini tidak sesuai")}`);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(data.newPassword, 10) },
  });

  // Invalidate every existing session, then re-issue one for this device so the
  // user stays signed in here while other devices are forced to log in again.
  const tokenVersion = await revokeUserSessions(user.id);
  await createSession(user.id, tokenVersion);

  await prisma.activityLog.create({
    data: {
      action: "Password diubah",
      detail: `${user.name} mengubah password akun`,
      userId: user.id,
      icon: "lock",
      entity: "user",
      entityId: user.id,
    },
  });

  revalidatePath("/settings");
  redirect("/settings?ok=Password berhasil diubah");
}

/* -------------------------------------------------------------------------- */
/* Two-factor authentication (TOTP / Google Authenticator)                    */
/* -------------------------------------------------------------------------- */

export type TwoFactorSetupState = {
  error?: string;
  secret?: string;
  otpauthUri?: string;
  qrSvg?: string;
};

export type TwoFactorConfirmState = { error?: string; ok?: boolean };
export type TwoFactorDisableState = { error?: string; ok?: boolean };

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Kode harus terdiri dari 6 digit angka");

/**
 * Starts enrollment: generates a fresh secret and returns the QR code rendered
 * by the server. The secret is stored but 2FA stays off until a valid code is
 * confirmed, so an abandoned setup can never lock the user out.
 */
export async function startTwoFactorSetup(
  _prev: TwoFactorSetupState,
  _formData: FormData,
): Promise<TwoFactorSetupState> {
  const user = await requireUser();
  if (user.twoFactorEnabled) {
    return { error: "Verifikasi dua langkah sudah aktif." };
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: secret, twoFactorEnabled: false },
  });

  const otpauthUri = buildOtpauthUri({ secret, accountName: user.email });
  const qrSvg = await QRCode.toString(otpauthUri, {
    type: "svg",
    margin: 1,
    width: 220,
    color: { dark: "#0b1120", light: "#ffffff" },
  });

  return { secret, otpauthUri, qrSvg };
}

/** Confirms enrollment by validating the first 6-digit code from the app. */
export async function confirmTwoFactorSetup(
  _prev: TwoFactorConfirmState,
  formData: FormData,
): Promise<TwoFactorConfirmState> {
  const parsed = otpCodeSchema.safeParse(String(formData.get("code") ?? ""));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Kode tidak valid" };
  }

  const user = await requireUser();
  const stored = await prisma.user.findUnique({
    where: { id: user.id },
    select: { twoFactorSecret: true, twoFactorEnabled: true },
  });

  if (!stored?.twoFactorSecret) {
    return { error: "Mulai pengaturan authenticator terlebih dahulu." };
  }
  if (stored.twoFactorEnabled) return { ok: true };

  if (!verifyTotp(stored.twoFactorSecret, parsed.data)) {
    return { error: "Kode salah. Pastikan jam perangkat Anda benar lalu coba lagi." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: true, twoFactorEnabledAt: new Date() },
  });

  await prisma.activityLog.create({
    data: {
      action: "2FA diaktifkan",
      detail: `${user.name} mengaktifkan verifikasi dua langkah (Google Authenticator)`,
      userId: user.id,
      icon: "shield-check",
      entity: "user",
      entityId: user.id,
    },
  });

  revalidatePath("/settings");
  return { ok: true };
}

/** Disables 2FA. Requires the account password as a step-up check. */
export async function disableTwoFactor(
  _prev: TwoFactorDisableState,
  formData: FormData,
): Promise<TwoFactorDisableState> {
  const password = String(formData.get("password") ?? "");
  if (!password) return { error: "Password wajib diisi untuk menonaktifkan 2FA." };

  const user = await requireUser();
  const stored = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true, twoFactorEnabled: true },
  });
  if (!stored) return { error: "Pengguna tidak ditemukan." };
  if (!stored.twoFactorEnabled) return { ok: true };

  const valid = await bcrypt.compare(password, stored.passwordHash);
  if (!valid) return { error: "Password tidak sesuai." };

  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorEnabledAt: null },
  });

  await prisma.activityLog.create({
    data: {
      action: "2FA dinonaktifkan",
      detail: `${user.name} menonaktifkan verifikasi dua langkah`,
      userId: user.id,
      icon: "shield-off",
      entity: "user",
      entityId: user.id,
    },
  });

  revalidatePath("/settings");
  return { ok: true };
}