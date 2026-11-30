import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Runtime configuration for the deep-scan modules. A single row (id = "global")
 * is edited by SUPER_ADMIN in /settings/scanner. The scanner falls back to these
 * defaults when the row is missing or the database is briefly unavailable, so a
 * configuration problem can never stop a scan from running.
 */
export type ScannerConfig = {
  enableSecrets: boolean;
  enablePlatform: boolean;
  enableOpenapi: boolean;
  enableRedirect: boolean;
  enableAuthReplay: boolean;
  maxJsBundles: number;
  maxProbes: number;
  requestDelayMs: number;
  canaryHost: string;
  // Passive login-page hardening hints (read-only; never attempts a login).
  enableLoginHardening: boolean;
  // Phase 1: Nuclei template engine (opt-in).
  enableNuclei: boolean;
  nucleiBin: string;
  nucleiSeverities: string;
  nucleiTags: string;
  nucleiTimeoutSec: number;
  // Phase 1: scheduled re-scanning.
  enableSchedule: boolean;
  scheduleTickMinutes: number;
  // Phase 3: crawler + form handling.
  enableCrawl: boolean;
  crawlMaxPages: number;
  crawlMaxDepth: number;
  // Phase 4: active injection testing.
  enableActiveTesting: boolean;
  activeMaxProbes: number;
  // Phase 5: authenticated scanning.
  enableAuthScan: boolean;
  // Phase 6: headless browser (DOM-XSS / SPA).
  enableHeadless: boolean;
};

export const DEFAULT_SCANNER_CONFIG: ScannerConfig = {
  enableSecrets: true,
  enablePlatform: true,
  enableOpenapi: true,
  enableRedirect: true,
  enableAuthReplay: false,
  maxJsBundles: 15,
  maxProbes: 60,
  requestDelayMs: 120,
  canaryHost: "linmas-canary.invalid",
  enableLoginHardening: true,
  enableNuclei: false,
  nucleiBin: "nuclei",
  nucleiSeverities: "critical,high,medium",
  nucleiTags: "",
  nucleiTimeoutSec: 120,
  enableSchedule: false,
  scheduleTickMinutes: 15,
  enableCrawl: false,
  crawlMaxPages: 40,
  crawlMaxDepth: 3,
  enableActiveTesting: false,
  activeMaxProbes: 80,
  enableAuthScan: false,
  enableHeadless: false,
};

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.trunc(Number.isFinite(value) ? value : min)));

const NUCLEI_SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;

/** Normalise a comma-separated severity list to known Nuclei severities. */
function normaliseSeverities(raw: string): string {
  const wanted = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => (NUCLEI_SEVERITIES as readonly string[]).includes(s));
  const unique = [...new Set(wanted)];
  return unique.length ? unique.join(",") : DEFAULT_SCANNER_CONFIG.nucleiSeverities;
}

/** Keep tags to the safe character set Nuclei accepts (they are passed as an argv element). */
function normaliseTags(raw: string): string {
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, ""))
    .filter(Boolean)
    .slice(0, 20)
    .join(",");
}

function normalise(input: Partial<ScannerConfig>): ScannerConfig {
  const canary = (input.canaryHost ?? DEFAULT_SCANNER_CONFIG.canaryHost).trim().toLowerCase();
  const bin = (input.nucleiBin ?? DEFAULT_SCANNER_CONFIG.nucleiBin).trim().slice(0, 260);
  return {
    enableSecrets: input.enableSecrets ?? DEFAULT_SCANNER_CONFIG.enableSecrets,
    enablePlatform: input.enablePlatform ?? DEFAULT_SCANNER_CONFIG.enablePlatform,
    enableOpenapi: input.enableOpenapi ?? DEFAULT_SCANNER_CONFIG.enableOpenapi,
    enableRedirect: input.enableRedirect ?? DEFAULT_SCANNER_CONFIG.enableRedirect,
    enableAuthReplay: input.enableAuthReplay ?? DEFAULT_SCANNER_CONFIG.enableAuthReplay,
    maxJsBundles: clampInt(input.maxJsBundles ?? DEFAULT_SCANNER_CONFIG.maxJsBundles, 0, 40),
    maxProbes: clampInt(input.maxProbes ?? DEFAULT_SCANNER_CONFIG.maxProbes, 0, 200),
    requestDelayMs: clampInt(input.requestDelayMs ?? DEFAULT_SCANNER_CONFIG.requestDelayMs, 0, 2000),
    // A canary must be a bare hostname: a URL/path here would let the redirect
    // probe build a Location check that can never match (or leak a path).
    canaryHost: /^[a-z0-9.-]+$/.test(canary) ? canary : DEFAULT_SCANNER_CONFIG.canaryHost,
    enableLoginHardening: input.enableLoginHardening ?? DEFAULT_SCANNER_CONFIG.enableLoginHardening,
    enableNuclei: input.enableNuclei ?? DEFAULT_SCANNER_CONFIG.enableNuclei,
    nucleiBin: bin || DEFAULT_SCANNER_CONFIG.nucleiBin,
    nucleiSeverities: normaliseSeverities(input.nucleiSeverities ?? DEFAULT_SCANNER_CONFIG.nucleiSeverities),
    nucleiTags: normaliseTags(input.nucleiTags ?? DEFAULT_SCANNER_CONFIG.nucleiTags),
    nucleiTimeoutSec: clampInt(input.nucleiTimeoutSec ?? DEFAULT_SCANNER_CONFIG.nucleiTimeoutSec, 10, 600),
    enableSchedule: input.enableSchedule ?? DEFAULT_SCANNER_CONFIG.enableSchedule,
    scheduleTickMinutes: clampInt(input.scheduleTickMinutes ?? DEFAULT_SCANNER_CONFIG.scheduleTickMinutes, 1, 1440),
    enableCrawl: input.enableCrawl ?? DEFAULT_SCANNER_CONFIG.enableCrawl,
    crawlMaxPages: clampInt(input.crawlMaxPages ?? DEFAULT_SCANNER_CONFIG.crawlMaxPages, 1, 200),
    crawlMaxDepth: clampInt(input.crawlMaxDepth ?? DEFAULT_SCANNER_CONFIG.crawlMaxDepth, 0, 6),
    enableActiveTesting: input.enableActiveTesting ?? DEFAULT_SCANNER_CONFIG.enableActiveTesting,
    activeMaxProbes: clampInt(input.activeMaxProbes ?? DEFAULT_SCANNER_CONFIG.activeMaxProbes, 0, 400),
    enableAuthScan: input.enableAuthScan ?? DEFAULT_SCANNER_CONFIG.enableAuthScan,
    enableHeadless: input.enableHeadless ?? DEFAULT_SCANNER_CONFIG.enableHeadless,
  };
}

export async function loadScannerConfig(): Promise<ScannerConfig> {
  try {
    const row = await prisma.scannerConfig.findUnique({ where: { id: "global" } });
    if (!row) return { ...DEFAULT_SCANNER_CONFIG };
    return normalise(row);
  } catch {
    return { ...DEFAULT_SCANNER_CONFIG };
  }
}

export async function ensureScannerConfig(): Promise<ScannerConfig> {
  const existing = await prisma.scannerConfig.findUnique({ where: { id: "global" } });
  if (existing) return normalise(existing);
  const created = await prisma.scannerConfig.create({ data: { id: "global" } });
  return normalise(created);
}