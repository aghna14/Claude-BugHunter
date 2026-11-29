"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession, requireUser, revokeUserSessions } from "@/lib/auth";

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