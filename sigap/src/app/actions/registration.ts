"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { getClientIp } from "@/lib/request-ip";
import { verifyCaptcha } from "@/lib/captcha";

/** Public form submissions allowed per IP within the window. */
const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_IP = 5;

const requestSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  opdId: z.string().min(1, "Perangkat daerah wajib dipilih"),
  jobTitle: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  reason: z.string().trim().max(1000, "Alasan maksimal 1000 karakter").optional(),
  // Honeypot: real users never fill this hidden field.
  website: z.string().optional(),
});

export type RegisterState = { ok?: boolean; error?: string };

/**
 * Public account request for an OPD operator. Creates a PENDING request — no
 * user account exists until an administrator approves it.
 *
 * The response is intentionally generic on success so the form cannot be used
 * to enumerate which emails already have accounts.
 */
export async function submitAccountRequest(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const parsed = requestSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const data = parsed.data;

  // Silently accept bot submissions caught by the honeypot.
  if (data.website) return { ok: true };

  const ip = await getClientIp();

  // Anti-bot gate. Checked after the honeypot so detected bots still get the
  // generic success response, but before any account-request work happens.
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
    };
  }

  const since = new Date(Date.now() - REQUEST_WINDOW_MS);
  const recent = await prisma.accountRequest.count({ where: { ip, createdAt: { gte: since } } });
  if (recent >= MAX_REQUESTS_PER_IP) {
    return { error: "Terlalu banyak permohonan dari jaringan ini. Silakan coba lagi nanti." };
  }

  const opd = await prisma.opd.findUnique({ where: { id: data.opdId }, select: { id: true, name: true } });
  if (!opd) return { error: "Perangkat daerah tidak valid." };

  const email = data.email.toLowerCase();

  // Already has an account, or already has a pending request? Respond exactly
  // like a fresh submission so the form cannot be used to enumerate accounts.
  const [existingUser, pending] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.accountRequest.findFirst({ where: { email, status: "PENDING" }, select: { id: true } }),
  ]);
  if (!existingUser && !pending) {
    await prisma.accountRequest.create({
      data: {
        name: data.name,
        email,
        phone: data.phone || null,
        jobTitle: data.jobTitle || null,
        reason: data.reason || null,
        opdId: opd.id,
        ip,
      },
    });

    await prisma.activityLog.create({
      data: {
        action: "Permohonan akun OPD",
        detail: `${data.name} — ${email} — ${opd.name}`,
        entity: "account_request",
        icon: "user-plus",
      },
    });

    const admins = await prisma.user.findMany({
      where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type: "info",
          title: "Permohonan akun operator OPD",
          message: `${data.name} (${email}) dari ${opd.name} mengajukan akun operator.`,
          link: "/users/requests",
        })),
      });
    }
  }

  return { ok: true };
}

const approveSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(3, "Nama minimal 3 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  opdId: z.string().min(1, "Perangkat daerah wajib dipilih"),
  jobTitle: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(8, "Password awal minimal 8 karakter"),
});

export async function approveAccountRequest(formData: FormData) {
  const actor = await requireUser();
  if (!canManage(actor.role)) redirect("/");

  const parsed = approveSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/users/requests?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  const request = await prisma.accountRequest.findUnique({ where: { id: data.id } });
  if (!request) redirect("/users/requests?err=Permohonan tidak ditemukan");
  if (request.status !== "PENDING") redirect("/users/requests?err=Permohonan sudah diproses");

  const email = data.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) {
    redirect(`/users/requests?err=${encodeURIComponent("Email sudah terdaftar sebagai pengguna")}`);
  }

  const created = await prisma.user.create({
    data: {
      name: data.name,
      email,
      passwordHash: await bcrypt.hash(data.password, 10),
      // Requests are specifically for OPD operators; never derive the role
      // from client input.
      role: "OPD",
      opdId: data.opdId,
      phone: data.phone || request.phone || null,
      jobTitle: data.jobTitle || request.jobTitle || null,
    },
  });

  await prisma.accountRequest.update({
    where: { id: request.id },
    data: {
      status: "APPROVED",
      name: data.name,
      email,
      opdId: data.opdId,
      decidedById: actor.id,
      decidedAt: new Date(),
      createdUserId: created.id,
      decisionNote: null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Permohonan akun disetujui",
      detail: `${created.name} — ${created.email}`,
      entity: "account_request",
      entityId: request.id,
      userId: actor.id,
      icon: "user-check",
    },
  });

  await prisma.notification.create({
    data: {
      userId: created.id,
      type: "success",
      title: "Akun operator OPD aktif",
      message: "Akun Anda telah dibuat. Gunakan password awal yang diberikan administrator.",
      link: "/",
    },
  });

  revalidatePath("/users");
  revalidatePath("/users/requests");
  redirect(`/users/requests?ok=${encodeURIComponent("Permohonan disetujui dan akun berhasil dibuat")}`);
}

const rejectSchema = z.object({
  id: z.string().min(1),
  note: z.string().trim().max(1000, "Catatan maksimal 1000 karakter").optional(),
});

export async function rejectAccountRequest(formData: FormData) {
  const actor = await requireUser();
  if (!canManage(actor.role)) redirect("/");

  const parsed = rejectSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/users/requests?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  const request = await prisma.accountRequest.findUnique({ where: { id: data.id } });
  if (!request) redirect("/users/requests?err=Permohonan tidak ditemukan");
  if (request.status !== "PENDING") redirect("/users/requests?err=Permohonan sudah diproses");

  await prisma.accountRequest.update({
    where: { id: request.id },
    data: {
      status: "REJECTED",
      decidedById: actor.id,
      decidedAt: new Date(),
      decisionNote: data.note || null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Permohonan akun ditolak",
      detail: `${request.name} — ${request.email}`,
      entity: "account_request",
      entityId: request.id,
      userId: actor.id,
      icon: "user-x",
    },
  });

  revalidatePath("/users");
  revalidatePath("/users/requests");
  redirect(`/users/requests?ok=${encodeURIComponent("Permohonan ditolak")}`);
}