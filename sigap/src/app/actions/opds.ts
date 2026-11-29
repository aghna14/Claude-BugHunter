"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { slugify } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(3, "Nama perangkat daerah minimal 3 karakter"),
  code: z.string().trim().min(2, "Kode wajib diisi"),
  head: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  color: z.string().optional(),
});

async function requireAdmin() {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/opds?err=Hanya administrator yang dapat mengelola data ini");
  return user;
}

export async function createOpd(formData: FormData) {
  const user = await requireAdmin();
  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect(`/opds?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  const data = parsed.data;

  const slug = slugify(data.name) || `opd-${Date.now()}`;
  const exists = await prisma.opd.findFirst({ where: { OR: [{ slug }, { code: data.code.toUpperCase() }] } });
  if (exists) redirect(`/opds?err=${encodeURIComponent("Nama atau kode perangkat daerah sudah digunakan")}`);

  const opd = await prisma.opd.create({
    data: {
      name: data.name,
      slug,
      code: data.code.toUpperCase(),
      head: data.head || null,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      color: data.color || "#6366f1",
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Perangkat daerah ditambahkan",
      detail: `${opd.name} (${opd.code})`,
      userId: user.id,
      icon: "building",
      entity: "opd",
      entityId: opd.id,
    },
  });

  revalidatePath("/opds");
  revalidatePath("/");
  redirect(`/opds?ok=Perangkat daerah berhasil ditambahkan`);
}

export async function updateOpd(formData: FormData) {
  const user = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect(`/opds?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  const data = parsed.data;

  const opd = await prisma.opd.findUnique({ where: { id } });
  if (!opd) redirect("/opds?err=Perangkat daerah tidak ditemukan");

  await prisma.opd.update({
    where: { id },
    data: {
      name: data.name,
      code: data.code.toUpperCase(),
      head: data.head || null,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      color: data.color || opd.color,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Perangkat daerah diperbarui",
      detail: data.name,
      userId: user.id,
      icon: "building",
      entity: "opd",
      entityId: id,
    },
  });

  revalidatePath("/opds");
  revalidatePath(`/opds`);
  redirect("/opds?ok=Data perangkat daerah diperbarui");
}

export async function deleteOpd(formData: FormData) {
  const user = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  const opd = await prisma.opd.findUnique({
    where: { id },
    include: { _count: { select: { applications: true, users: true } } },
  });
  if (!opd) redirect("/opds?err=Perangkat daerah tidak ditemukan");

  if (opd._count.applications > 0) {
    redirect(`/opds?err=${encodeURIComponent("Tidak dapat menghapus OPD yang masih memiliki aplikasi terdaftar")}`);
  }

  await prisma.opd.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Perangkat daerah dihapus",
      detail: opd.name,
      userId: user.id,
      icon: "trash",
      entity: "opd",
      entityId: id,
    },
  });

  revalidatePath("/opds");
  redirect("/opds?ok=Perangkat daerah berhasil dihapus");
}