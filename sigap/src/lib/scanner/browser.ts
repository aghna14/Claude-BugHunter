import "server-only";

import { fingerprintOf } from "./checks";
import type { ScannerConfig } from "./config";
import type { CrawlResult } from "./crawl";
import type { Finding } from "./types";

/**
 * Headless-browser checks (DOM-XSS / SPA).
 *
 * Requires Playwright + Chromium on the server. Like active testing this is
 * double-gated (global toggle + per-application opt-in) because it executes
 * JavaScript on the target in a real browser.
 *
 * Detection is proof-based: a finding is only emitted when the injected payload
 * actually fires a JavaScript dialog in the headless page.
 */

export async function runHeadlessChecks({
  crawl,
  config,
  allowed,
  log,
  headers,
}: {
  target: string;
  crawl: CrawlResult | null;
  config: ScannerConfig;
  allowed: boolean;
  log: (msg: string) => void;
  headers?: Record<string, string>;
}): Promise<Finding[]> {
  if (!config.enableHeadless) {
    log("Headless browser dimatikan oleh konfigurasi.");
    return [];
  }
  if (!allowed) {
    log("Headless browser dilewati: aplikasi belum mencentang 'izinkan uji aktif'.");
    return [];
  }
  if (!crawl || crawl.queries.length === 0) {
    log("Headless browser: tidak ada parameter URL untuk diuji (crawler tidak menemukan permukaan).");
    return [];
  }

  let chromium: any;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    log("Headless browser tidak tersedia: paket playwright belum terpasang di server.");
    return [];
  }

  const findings: Finding[] = [];
  let browser: any = null;
  let tested = 0;

  try {
    // Prefer the full Chromium build in new-headless mode (channel "chromium").
    // This does not need the separate chromium-headless-shell download, which is
    // often the piece that fails on restricted networks. Fall back to the default
    // launch (headless shell) if the channel is unavailable.
    try {
      browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    } catch {
      browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    }
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      userAgent: "LINMAS-SecurityScanner/1.0 (authorized assessment)",
      ...(headers ? { extraHTTPHeaders: headers } : {}),
    });
    const page = await context.newPage();
    const budget = Math.min(12, Math.max(1, config.activeMaxProbes));
    const seen = new Set<string>();

    for (const query of crawl.queries) {
      for (const param of query.params) {
        if (tested >= budget) break;
        const testKey = `${query.pageUrl}|${param}`;
        if (seen.has(testKey)) continue;
        seen.add(testKey);
        tested++;

        const rand = Math.random().toString(36).slice(2, 8);
        const marker = `linmasxss${rand}`;
        const payload = `"><img src=x onerror=alert('${marker}')>`;
        let url: URL;
        try {
          url = new URL(query.pageUrl);
        } catch {
          continue;
        }
        url.searchParams.set(param, payload);

        let fired = false;
        const onDialog = (dialog: any) => {
          fired = true;
          dialog.dismiss().catch(() => {});
        };
        page.on("dialog", onDialog);
        try {
          await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 15_000 });
          await page.waitForTimeout(700);
        } catch {
          /* navigation/timeout: do not judge */
        } finally {
          page.off("dialog", onDialog);
        }

        if (fired) {
          findings.push({
            fingerprint: fingerprintOf("headless", "dom-xss", testKey).toLowerCase(),
            title: `DOM/Reflected XSS dieksekusi di browser — parameter "${param}"`,
            category: "A03:2021 Injection",
            cwe: "CWE-79",
            severity: "HIGH",
            surface: query.pageUrl,
            description:
              `Halaman memuat parameter "${param}" ke dalam DOM lalu mengeksekusinya. Payload dijalankan di Chromium headless ` +
              `dan memicu dialog JavaScript, yang membuktikan eksekusi skrip.`,
            impact:
              "JavaScript penyerang berjalan di browser korban: pencurian sesi, aksi atas nama korban, atau defacing.",
            evidence: `URL: ${url.toString()}\nPayload: ${payload}\nBukti: event 'dialog' terpicu di Chromium headless.`,
            remediation:
              "Encode output sesuai konteks, hindari innerHTML dengan input tak tepercaya, dan terapkan Content-Security-Policy yang ketat.",
            tags: ["headless", "dom-xss", "xss", "terkonfirmasi"],
          });
        }
      }
      if (tested >= budget) break;
    }
  } catch (e) {
    log(`Headless browser gagal (diabaikan): ${(e as Error).message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  log(`Headless browser: ${tested} parameter diuji, ${findings.length} eksekusi XSS terkonfirmasi.`);
  return findings;
}