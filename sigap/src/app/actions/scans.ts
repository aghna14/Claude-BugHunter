"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff } from "@/lib/auth";
import { loadScannerConfig } from "@/lib/scanner/config";
import { encryptJson } from "@/lib/scanner/crypto";
import { validateAuthReplayOptions } from "@/lib/scanner/auth-replay";
import { validateLoginOptions } from "@/lib/scanner/auth-scan";

const createSchema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  profile: z.enum(["PASSIVE", "STANDARD", "DEEP"]).default("STANDARD"),
  target: z.string().optional(),
  consent: z.string().optional(),
  identityA: z.string().optional(),
  identityB: z.string().optional(),
  markerA: z.string().optional(),
  idorEndpoints: z.string().optional(),
  objectIds: z.string().optional(),
  loginUrl: z.string().optional(),
  loginUsername: z.string().optional(),
  loginPassword: z.string().optional(),
  loginUserField: z.string().optional(),
  loginPassField: z.string().optional(),
  loginSuccess: z.string().optional(),
});

function lines(value: string | undefined): string[] {
  return (value ?? "")
    .split(/\r?\n/)
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url;
  } catch {
    return null;
  }
}

async function uniqueScanCode(year: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = `SCAN-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await prisma.scanJob.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `SCAN-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export async function createScanJob(formData: FormData) {
  const user = await requireStaff();
  const back = String(formData.get("back") ?? "/scans");
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`${back}?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Data tidak valid")}`);
  }
  const data = parsed.data;

  if (!data.consent) {
    redirect(`${back}?err=${encodeURIComponent("Konfirmasi otorisasi pengujian wajib dicentang.")}`);
  }

  const app = await prisma.application.findUnique({ where: { id: data.applicationId }, include: { opd: true } });
  if (!app) redirect(`${back}?err=Aplikasi tidak ditemukan`);

  const target = (data.target?.trim() || app.url || "").trim();
  if (!target) {
    redirect(`${back}?err=${encodeURIComponent("Aplikasi belum memiliki URL. Isi URL target secara manual.")}`);
  }
  const url = parseHttpUrl(target);
  if (!url) {
    redirect(`${back}?err=${encodeURIComponent("URL target tidak valid (harus http/https).")}`);
  }

  // Optional authenticated replay (IDOR/BOLA). Identities are encrypted at rest;
  // they never appear in the audit log or in ScanJob.target/options plaintext.
  let authBlob: string | undefined;
  const identityA = data.identityA?.trim() ?? "";
  const identityB = data.identityB?.trim() ?? "";
  const markerA = data.markerA?.trim() ?? "";
  const endpoints = lines(data.idorEndpoints);
  const objectIds = lines(data.objectIds);
  const wantsAuthReplay = Boolean(identityA || identityB || markerA || endpoints.length || objectIds.length);

  if (wantsAuthReplay) {
    if (data.profile !== "DEEP") {
      redirect(`${back}?err=${encodeURIComponent("Uji terautentikasi hanya tersedia pada profil Mendalam.")}`);
    }
    const scannerCfg = await loadScannerConfig();
    if (!scannerCfg.enableAuthReplay) {
      redirect(`${back}?err=${encodeURIComponent("Uji terautentikasi dinonaktifkan oleh Super Admin.")}`);
    }
    const validated = validateAuthReplayOptions(
      { identityA, identityB, markerA, endpoints, objectIds },
      url.origin,
    );
    if (!validated.ok) {
      redirect(`${back}?err=${encodeURIComponent(validated.error)}`);
    }
    authBlob = encryptJson(validated.value);
  }

  // Optional form-based authenticated scanning (login -> crawl -> test).
  let loginBlob: string | undefined;
  const wantsLogin = Boolean((data.loginUsername ?? "").trim() || data.loginPassword);
  if (wantsLogin) {
    if (data.profile !== "DEEP") {
      redirect(`${back}?err=${encodeURIComponent("Scan ber-autentikasi hanya tersedia pada profil Mendalam.")}`);
    }
    const scannerCfg = await loadScannerConfig();
    if (!scannerCfg.enableAuthScan) {
      redirect(`${back}?err=${encodeURIComponent("Scan ber-autentikasi dinonaktifkan oleh Super Admin.")}`);
    }
    const loginValidated = validateLoginOptions(
      {
        loginUrl: data.loginUrl,
        usernameField: data.loginUserField,
        passwordField: data.loginPassField,
        username: data.loginUsername,
        password: data.loginPassword,
        successContains: data.loginSuccess,
      },
      url.origin,
    );
    if (!loginValidated.ok) {
      redirect(`${back}?err=${encodeURIComponent(loginValidated.error)}`);
    }
    loginBlob = encryptJson(loginValidated.value);
  }

  const year = new Date().getFullYear();
  const code = await uniqueScanCode(year);

  const job = await prisma.scanJob.create({
    data: {
      code,
      status: "QUEUED",
      profile: data.profile,
      target: url.toString(),
      engine: data.profile === "DEEP" ? "builtin+claude-bughunter" : "builtin",
      options: JSON.stringify({
        profile: data.profile,
        consentBy: user.id,
        ...(authBlob ? { auth: authBlob } : {}),
        ...(loginBlob ? { login: loginBlob } : {}),
      }),
      consentedAt: new Date(),
      applicationId: app.id,
      triggeredById: user.id,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Pemindaian keamanan dijadwalkan",
      detail: `${code} · ${app.name} · profil ${data.profile}`,
      userId: user.id,
      icon: "scan",
      entity: "scan",
      entityId: job.id,
    },
  });

  revalidatePath("/scans");
  revalidatePath(`/applications/${app.id}`);
  redirect(`/scans/${job.id}?ok=Pemindaian dijadwalkan`);
}

export async function deleteScanJob(formData: FormData) {
  const user = await requireStaff();
  if (!canManage(user.role)) redirect("/scans?err=Hanya administrator yang dapat menghapus riwayat pemindaian");

  const id = String(formData.get("id") ?? "");
  const job = await prisma.scanJob.findUnique({ where: { id }, select: { id: true, code: true, findingsCount: true } });
  if (!job) redirect("/scans?err=Pemindaian tidak ditemukan");

  await prisma.scanJob.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      action: "Riwayat pemindaian dihapus",
      detail: `${job.code} (${job.findingsCount} temuan tetap tersimpan)`,
      userId: user.id,
      icon: "trash",
      entity: "scan",
      entityId: id,
    },
  });

  revalidatePath("/scans");
  redirect("/scans?ok=Riwayat pemindaian dihapus. Temuan yang sudah tercatat tetap tersimpan.");
}

export async function requeueScanJob(formData: FormData) {
  await requireStaff();
  const id = String(formData.get("id") ?? "");
  const job = await prisma.scanJob.findUnique({ where: { id } });
  if (!job) redirect("/scans?err=Pemindaian tidak ditemukan");
  if (job.status === "RUNNING") redirect(`/scans/${id}?err=Pemindaian masih berjalan`);

  await prisma.scanJob.update({
    where: { id },
    data: { status: "QUEUED", error: null, log: "", findingsCount: 0, summary: null, startedAt: null, finishedAt: null, durationMs: null },
  });
  revalidatePath(`/scans/${id}`);
  redirect(`/scans/${id}?ok=Pemindaian diantrekan ulang`);
}

const scheduleSchema = z.object({
  applicationId: z.string().min(1, "Aplikasi wajib dipilih"),
  scanEnabled: z.string().optional(),
  allowActiveScan: z.string().optional(),
  scanProfile: z.enum(["PASSIVE", "STANDARD", "DEEP"]).default("DEEP"),
  scanIntervalHours: z.coerce.number().int().min(1).max(8760),
});

function withQuery(back: string, key: "ok" | "err", message: string): string {
  return `${back}${back.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`;
}

/**
 * Configure per-application scheduled scanning. Off by default; the global
 * scheduler must also be enabled by a Super Admin before any job is created.
 */
export async function updateScanSchedule(formData: FormData) {
  const user = await requireStaff();
  const back = String(formData.get("back") ?? "/scans");
  if (!canManage(user.role)) redirect(withQuery(back, "err", "Hanya administrator yang dapat mengatur jadwal pemindaian"));

  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(withQuery(back, "err", parsed.error.issues[0]?.message ?? "Jadwal tidak valid"));
  }
  const data = parsed.data;
  const app = await prisma.application.findUnique({ where: { id: data.applicationId }, select: { id: true, name: true } });
  if (!app) redirect(withQuery(back, "err", "Aplikasi tidak ditemukan"));

  const enabled = data.scanEnabled === "on";
  const now = Date.now();
  await prisma.application.update({
    where: { id: app.id },
    data: {
      scanEnabled: enabled,
      allowActiveScan: data.allowActiveScan === "on",
      scanProfile: data.scanProfile,
      scanIntervalHours: data.scanIntervalHours,
      scanNextAt: enabled ? new Date(now + data.scanIntervalHours * 3_600_000) : null,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Jadwal pemindaian diperbarui",
      detail:
        `${app.name} · ${enabled ? "aktif" : "nonaktif"} · profil ${data.scanProfile}` +
        (enabled ? ` · tiap ${data.scanIntervalHours} jam` : "") +
        (data.allowActiveScan === "on" ? " · uji aktif diizinkan" : ""),
      userId: user.id,
      icon: "scan",
      entity: "application",
      entityId: app.id,
    },
  });

  revalidatePath(`/applications/${app.id}`);
  revalidatePath("/scans");
  redirect(withQuery(back, "ok", enabled ? "Jadwal pemindaian disimpan" : "Jadwal pemindaian dinonaktifkan"));
}

/**
 * Trigger a verification scan for an application. When it completes, any
 * previously-detected finding that no longer reproduces is marked VERIFIED.
 */
export async function startVerificationScan(formData: FormData) {
  const user = await requireStaff();
  const applicationId = String(formData.get("applicationId") ?? "");
  const back = String(formData.get("back") ?? `/applications/${applicationId}?tab=pemindaian`);

  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, name: true, url: true },
  });
  if (!app) redirect(withQuery(back, "err", "Aplikasi tidak ditemukan"));
  if (!app.url) redirect(withQuery(back, "err", "Aplikasi belum memiliki URL untuk diverifikasi"));

  const running = await prisma.scanJob.findFirst({
    where: { applicationId: app.id, purpose: "VERIFY", status: { in: ["QUEUED", "RUNNING"] } },
    select: { id: true },
  });
  if (running) redirect(`/scans/${running.id}?ok=Verifikasi sedang berjalan`);

  const baseline = await prisma.scanJob.findFirst({
    where: { applicationId: app.id, status: "DONE", snapshot: { not: null } },
    orderBy: [{ finishedAt: "desc" }, { createdAt: "desc" }],
    select: { profile: true },
  });
  if (!baseline) {
    redirect(withQuery(back, "err", "Belum ada pemindaian baseline. Jalankan pemindaian biasa terlebih dahulu."));
  }

  const profile = (baseline?.profile as "PASSIVE" | "STANDARD" | "DEEP") ?? "DEEP";
  const year = new Date().getFullYear();
  const code = await uniqueScanCode(year);

  const job = await prisma.scanJob.create({
    data: {
      code,
      status: "QUEUED",
      profile,
      purpose: "VERIFY",
      target: app.url,
      engine: profile === "DEEP" ? "builtin+claude-bughunter" : "builtin",
      options: JSON.stringify({ profile, verifyBy: user.id }),
      consentedAt: new Date(),
      applicationId: app.id,
      triggeredById: user.id,
    },
  });

  await prisma.activityLog.create({
    data: {
      action: "Verifikasi perbaikan dimulai",
      detail: `${code} · ${app.name} · profil ${profile}`,
      userId: user.id,
      icon: "scan",
      entity: "scan",
      entityId: job.id,
    },
  });

  revalidatePath("/scans");
  revalidatePath(`/applications/${app.id}`);
  redirect(`/scans/${job.id}?ok=Verifikasi perbaikan dimulai`);
}