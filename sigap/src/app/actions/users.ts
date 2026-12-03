"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { clearRecoveryCodes } from "@/lib/two-factor";

const createSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "AUDITOR", "OPD"]),
  opdId: z.string().optional(),
  phone: z.string().optional(),
  jobTitle: z.string().optional(),
});

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(3, "Nama minimal 3 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "AUDITOR", "OPD"]),
  opdId: z.string().optional(),
  phone: z.string().optional(),
  jobTitle: z.string().optional(),
  isActive: z.string().optional(),
});

async function requireAdmin() {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/users?err=Hanya administrator yang dapat mengelola pengguna");
  return user;
}

export async function createUser(formData: FormData) {
  const actor = await requireAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect(`/users?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  const data = parsed.data;

  const exists = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
  if (exists) redirect(`/users?err=${encodeURIComponent("Email sudah terdaftar")}`);

  const role = data.role;
  const opdId = role === "OPD" ? data.opdId || null : role === "AUDITOR" ? data.opdId || null : null;

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash: await bcrypt.hash(data.password, 10),
      role,
      opdId,
      phone: data.phone || null,
      jobTitle: data.jobTitle || null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Pengguna ditambahkan",
      detail: `${user.name} — ${user.email}`,
      userId: actor.id,
      icon: "users",
      entity: "user",
      entityId: user.id,
    },
  });

  revalidatePath("/users");
  redirect("/users?ok=Pengguna berhasil ditambahkan");
}

export async function updateUser(formData: FormData) {
  const actor = await requireAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect(`/users?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  const data = parsed.data;

  const target = await prisma.user.findUnique({ where: { id: data.id } });
  if (!target) redirect("/users?err=Pengguna tidak ditemukan");

  if (data.role !== "OPD" && target.role === "SUPER_ADMIN") {
    const superAdmins = await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
    if (superAdmins <= 1) redirect(`/users?err=${encodeURIComponent("Minimal satu Super Admin harus tetap ada")}`);
  }

  const opdId = data.role === "OPD" ? data.opdId || null : data.role === "AUDITOR" ? data.opdId || null : null;
  const nextActive = data.isActive === "on" || data.isActive === "true";

  await prisma.user.update({
    where: { id: data.id },
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      role: data.role,
      opdId,
      phone: data.phone || null,
      jobTitle: data.jobTitle || null,
      isActive: nextActive,
      // Revoke sessions when an account is being switched off.
      ...(target.isActive && !nextActive ? { tokenVersion: { increment: 1 } } : {}),
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Pengguna diperbarui",
      detail: `${data.name} — ${data.role}`,
      userId: actor.id,
      icon: "users",
      entity: "user",
      entityId: data.id,
    },
  });

  revalidatePath("/users");
  redirect("/users?ok=Data pengguna diperbarui");
}

export async function resetUserPassword(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");

  if (password.length < 8) redirect(`/users?err=${encodeURIComponent("Password baru minimal 8 karakter")}`);

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) redirect("/users?err=Pengguna tidak ditemukan");

  await prisma.user.update({
    where: { id },
    data: { passwordHash: await bcrypt.hash(password, 10), tokenVersion: { increment: 1 } },
  });

  await prisma.activityLog.create({
    data: {
      action: "Password pengguna diubah",
      detail: target.name,
      userId: actor.id,
      icon: "lock",
      entity: "user",
      entityId: id,
    },
  });

  revalidatePath("/users");
  redirect("/users?ok=Password berhasil diperbarui");
}

export async function toggleUserActive(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) redirect("/users?err=Pengguna tidak ditemukan");
  if (target.id === actor.id) redirect(`/users?err=${encodeURIComponent("Anda tidak dapat menonaktifkan akun sendiri")}`);

  if (target.isActive) {
    const superAdmins = await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
    if (target.role === "SUPER_ADMIN" && superAdmins <= 1) {
      redirect(`/users?err=${encodeURIComponent("Minimal satu Super Admin harus tetap aktif")}`);
    }
  }

  await prisma.user.update({
    where: { id },
    data: { isActive: !target.isActive, ...(target.isActive ? { tokenVersion: { increment: 1 } } : {}) },
  });

  await prisma.activityLog.create({
    data: {
      action: target.isActive ? "Pengguna dinonaktifkan" : "Pengguna diaktifkan",
      detail: target.name,
      userId: actor.id,
      icon: "users",
      entity: "user",
      entityId: id,
    },
  });

  revalidatePath("/users");
  redirect(`/users?ok=${encodeURIComponent(target.isActive ? "Pengguna dinonaktifkan" : "Pengguna diaktifkan")}`);
}

/**
 * Administrator reset of a user's two-factor setup. This is the recovery path
 * when someone loses their authenticator device. It clears the secret and every
 * recovery code and revokes sessions, so privileged accounts are pushed back
 * through the mandatory-enrolment flow on their next login.
 */
export async function resetUserTwoFactor(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) redirect("/users?err=Pengguna tidak ditemukan");
  if (target.id === actor.id) {
    redirect(`/users?err=${encodeURIComponent("Kelola 2FA akun Anda sendiri dari halaman Pengaturan")}`);
  }

  await prisma.user.update({
    where: { id },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorEnabledAt: null,
      // Revoke every session so the reset takes effect immediately.
      tokenVersion: { increment: 1 },
    },
  });
  await clearRecoveryCodes(id);

  await prisma.activityLog.create({
    data: {
      action: "2FA pengguna direset",
      detail: `${target.name} (${target.email}) — verifikasi dua langkah dinonaktifkan oleh administrator`,
      userId: actor.id,
      icon: "shield-off",
      entity: "user",
      entityId: id,
    },
  });

  await prisma.notification.create({
    data: {
      userId: id,
      type: "warning",
      title: "Verifikasi dua langkah direset",
      message:
        "Administrator mereset verifikasi dua langkah akun Anda. Pada login berikutnya Anda akan diminta mengaktifkannya kembali.",
      link: "/settings",
    },
  });

  revalidatePath("/users");
  redirect("/users?ok=Verifikasi dua langkah berhasil direset");
}

export async function deleteUser(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) redirect("/users?err=Pengguna tidak ditemukan");
  if (target.id === actor.id) redirect(`/users?err=${encodeURIComponent("Anda tidak dapat menghapus akun sendiri")}`);

  await prisma.user.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Pengguna dihapus",
      detail: `${target.name} — ${target.email}`,
      userId: actor.id,
      icon: "trash",
      entity: "user",
      entityId: id,
    },
  });

  revalidatePath("/users");
  redirect("/users?ok=Pengguna berhasil dihapus");
}