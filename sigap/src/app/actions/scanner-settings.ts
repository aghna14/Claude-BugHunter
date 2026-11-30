"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth";
import { DEFAULT_SCANNER_CONFIG } from "@/lib/scanner/config";

const schema = z.object({
  maxJsBundles: z.coerce.number().int().min(0).max(40),
  maxProbes: z.coerce.number().int().min(0).max(200),
  requestDelayMs: z.coerce.number().int().min(0).max(2000),
  canaryHost: z
    .string()
    .trim()
    .min(3, "Host canary minimal 3 karakter")
    .max(253)
    .regex(/^[a-z0-9.-]+$/i, "Host canary hanya boleh berisi huruf, angka, titik, dan tanda hubung"),
  nucleiBin: z.string().trim().min(1, "Nama/path binary Nuclei wajib diisi").max(260),
  nucleiSeverities: z.string().trim().max(120).optional(),
  nucleiTags: z.string().trim().max(300).optional(),
  nucleiTimeoutSec: z.coerce.number().int().min(10).max(600),
  scheduleTickMinutes: z.coerce.number().int().min(1).max(1440),
  crawlMaxPages: z.coerce.number().int().min(1).max(200),
  crawlMaxDepth: z.coerce.number().int().min(0).max(6),
  activeMaxProbes: z.coerce.number().int().min(0).max(400),
});

function checked(formData: FormData, key: string): boolean {
  return formData.get(key) === "on";
}

export async function updateScannerConfig(formData: FormData) {
  const user = await requireSuperAdmin();

  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    redirect(`/settings/scanner?err=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Konfigurasi tidak valid")}`);
  }

  const data = {
    enableSecrets: checked(formData, "enableSecrets"),
    enablePlatform: checked(formData, "enablePlatform"),
    enableOpenapi: checked(formData, "enableOpenapi"),
    enableRedirect: checked(formData, "enableRedirect"),
    enableAuthReplay: checked(formData, "enableAuthReplay"),
    enableLoginHardening: checked(formData, "enableLoginHardening"),
    enableNuclei: checked(formData, "enableNuclei"),
    enableSchedule: checked(formData, "enableSchedule"),
    enableCrawl: checked(formData, "enableCrawl"),
    enableActiveTesting: checked(formData, "enableActiveTesting"),
    enableAuthScan: checked(formData, "enableAuthScan"),
    enableHeadless: checked(formData, "enableHeadless"),
    maxJsBundles: parsed.data.maxJsBundles,
    maxProbes: parsed.data.maxProbes,
    requestDelayMs: parsed.data.requestDelayMs,
    canaryHost: parsed.data.canaryHost.toLowerCase(),
    nucleiBin: parsed.data.nucleiBin,
    nucleiSeverities: parsed.data.nucleiSeverities || "critical,high,medium",
    nucleiTags: parsed.data.nucleiTags || "",
    nucleiTimeoutSec: parsed.data.nucleiTimeoutSec,
    scheduleTickMinutes: parsed.data.scheduleTickMinutes,
    crawlMaxPages: parsed.data.crawlMaxPages,
    crawlMaxDepth: parsed.data.crawlMaxDepth,
    activeMaxProbes: parsed.data.activeMaxProbes,
  };

  await prisma.scannerConfig.upsert({
    where: { id: "global" },
    create: { id: "global", ...data, updatedById: user.id },
    update: { ...data, updatedById: user.id },
  });

  await prisma.activityLog.create({
    data: {
      action: "Konfigurasi pemindai diperbarui",
      detail:
        `secret=${data.enableSecrets ? "on" : "off"}, platform=${data.enablePlatform ? "on" : "off"}, ` +
        `openapi=${data.enableOpenapi ? "on" : "off"}, redirect=${data.enableRedirect ? "on" : "off"}, ` +
        `auth-replay=${data.enableAuthReplay ? "on" : "off"}, login-hardening=${data.enableLoginHardening ? "on" : "off"}, ` +
        `nuclei=${data.enableNuclei ? "on" : "off"}, schedule=${data.enableSchedule ? "on" : "off"}, ` +
        `crawl=${data.enableCrawl ? "on" : "off"}, active=${data.enableActiveTesting ? "on" : "off"}, ` +
        `auth-scan=${data.enableAuthScan ? "on" : "off"}, headless=${data.enableHeadless ? "on" : "off"}`,
      userId: user.id,
      icon: "settings",
      entity: "system",
      entityId: "scanner-config",
    },
  });

  revalidatePath("/settings/scanner");
  revalidatePath("/scans");
  redirect("/settings/scanner?ok=Konfigurasi pemindai disimpan");
}

export async function resetScannerConfig() {
  const user = await requireSuperAdmin();
  await prisma.scannerConfig.upsert({
    where: { id: "global" },
    create: { id: "global" },
    update: { ...DEFAULT_SCANNER_CONFIG, updatedById: user.id },
  });
  await prisma.activityLog.create({
    data: {
      action: "Konfigurasi pemindai dikembalikan ke bawaan",
      userId: user.id,
      icon: "settings",
      entity: "system",
      entityId: "scanner-config",
    },
  });
  revalidatePath("/settings/scanner");
  redirect("/settings/scanner?ok=Konfigurasi dikembalikan ke nilai bawaan");
}