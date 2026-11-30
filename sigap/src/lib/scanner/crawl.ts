import "server-only";

import { safeGet } from "./ssrf";
import type { ScannerConfig } from "./config";

/**
 * Same-origin crawler + form handler.
 *
 * Breadth-first walk of the target origin used as the foundation for active
 * testing. Every request goes through `safeGet`, which re-validates each redirect
 * hop with the SSRF guard. The crawler is read-only (GET) and bounded by the
 * configured page/depth budget and request delay.
 *
 * It never submits a form; it only records the form's action, method and fields
 * so later modules can decide what to probe.
 */

export type CrawlInput = {
  name: string;
  type: string;
  value: string;
};

export type CrawlForm = {
  action: string;
  method: "GET" | "POST";
  pageUrl: string;
  hasPassword: boolean;
  inputs: CrawlInput[];
};

export type CrawlQuery = { pageUrl: string; params: string[] };

export type CrawlResult = {
  origin: string;
  pages: string[];
  links: string[];
  forms: CrawlForm[];
  queries: CrawlQuery[];
  loginForms: CrawlForm[];
};

/** Paths that would end a session or trigger a destructive action during crawl. */
const SKIP_PATH = /(?:logout|sign-?out|log-?out|keluar|exit|destroy)/i;

/** Static assets worth recording as links but not worth fetching as pages. */
const ASSET = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|mjs|map|woff2?|ttf|eot|pdf|zip|rar|7z|gz|tgz|mp4|mp3|avi|mov|webm|docx?|xlsx?|pptx?)(?:[?#]|$)/i;

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function normalizeUrl(base: string, raw: string): string | null {
  const trimmed = decodeEntities(raw.trim());
  if (!trimmed || trimmed.startsWith("#")) return null;
  if (/^(?:mailto:|tel:|javascript:|data:|about:|blob:)/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function attr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const match = re.exec(attrs);
  if (!match) return undefined;
  return decodeEntities((match[2] ?? match[3] ?? match[4] ?? "").trim());
}

export function parseForms(html: string, pageUrl: string): CrawlForm[] {
  const forms: CrawlForm[] = [];
  const formRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let match: RegExpExecArray | null;
  while ((match = formRe.exec(html))) {
    const attrs = match[1];
    const inner = match[2];
    const actionRaw = attr(attrs, "action");
    const action = normalizeUrl(pageUrl, actionRaw && actionRaw.length ? actionRaw : pageUrl) ?? pageUrl;
    const method = (attr(attrs, "method") ?? "GET").toUpperCase() === "POST" ? "POST" : "GET";

    const inputs: CrawlInput[] = [];
    const fieldRe = /<(?:input|textarea|select)\b([^>]*)>/gi;
    let field: RegExpExecArray | null;
    while ((field = fieldRe.exec(inner))) {
      const name = attr(field[1], "name");
      if (!name) continue;
      const type = (attr(field[1], "type") ?? "text").toLowerCase();
      const value = attr(field[1], "value") ?? "";
      inputs.push({ name, type, value });
    }

    forms.push({
      action,
      method,
      pageUrl,
      hasPassword: inputs.some((i) => i.type === "password"),
      inputs,
    });
  }
  return forms;
}

function parseLinks(html: string, baseUrl: string): string[] {
  const found = new Set<string>();
  const re = /<a\b[^>]*\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const url = normalizeUrl(baseUrl, match[2] ?? match[3] ?? match[4] ?? "");
    if (url) found.add(url);
  }
  return [...found];
}

function queryOf(url: string): CrawlQuery | null {
  try {
    const params = [...new URL(url).searchParams.keys()];
    return params.length ? { pageUrl: url, params } : null;
  } catch {
    return null;
  }
}

function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

/** Merge a second crawl (e.g. authenticated) into the first, de-duplicating. */
export function mergeCrawl(base: CrawlResult, extra: CrawlResult): void {
  const pushUnique = (arr: string[], items: string[]) => {
    for (const item of items) if (!arr.includes(item)) arr.push(item);
  };
  pushUnique(base.pages, extra.pages);
  pushUnique(base.links, extra.links);
  const formKey = (f: CrawlForm) => `${f.method} ${f.action} ${f.inputs.map((i) => i.name).sort().join(",")}`;
  const existingForms = new Set(base.forms.map(formKey));
  for (const form of extra.forms) {
    if (existingForms.has(formKey(form))) continue;
    existingForms.add(formKey(form));
    base.forms.push(form);
    if (form.hasPassword) base.loginForms.push(form);
  }
  const queryKey = (q: CrawlQuery) => `${q.pageUrl}|${q.params.join(",")}`;
  const existingQueries = new Set(base.queries.map(queryKey));
  for (const query of extra.queries) {
    if (existingQueries.has(queryKey(query))) continue;
    existingQueries.add(queryKey(query));
    base.queries.push(query);
  }
}

export async function crawlSite({
  target,
  config,
  log,
  headers,
  seeds,
}: {
  target: string;
  config: ScannerConfig;
  log: (msg: string) => void;
  /** Optional headers (e.g. an authenticated session cookie). */
  headers?: Record<string, string>;
  /** Extra same-origin URLs to start from (e.g. a post-login landing page). */
  seeds?: string[];
}): Promise<CrawlResult> {
  const result: CrawlResult = { origin: "", pages: [], links: [], forms: [], queries: [], loginForms: [] };
  if (!config.enableCrawl) {
    log("Crawler dimatikan oleh konfigurasi.");
    return result;
  }
  try {
    result.origin = new URL(target).origin;
  } catch {
    log("Crawler dilewati: target tidak valid.");
    return result;
  }

  const maxPages = Math.max(1, config.crawlMaxPages);
  const maxDepth = Math.max(0, config.crawlMaxDepth);
  const queue: { url: string; depth: number }[] = [{ url: target, depth: 0 }];
  for (const seed of seeds ?? []) {
    if (seed && sameOrigin(result.origin, seed)) queue.push({ url: seed, depth: 0 });
  }
  const seen = new Set<string>();
  const linkSet = new Set<string>();
  const formKeys = new Set<string>();

  while (queue.length > 0 && result.pages.length < maxPages) {
    const current = queue.shift();
    if (!current) break;
    const { depth } = current;
    const url = current.url.split("#")[0];
    if (seen.has(url) || !sameOrigin(result.origin, url)) continue;
    if (SKIP_PATH.test(pathOf(url))) continue;
    if (ASSET.test(url) && result.pages.length > 0) continue;
    seen.add(url);

    await sleep(config.requestDelayMs);
    let res;
    try {
      res = await safeGet(url, { timeoutMs: 12_000, maxBytes: 512 * 1024, maxRedirects: 2, headers });
    } catch (e) {
      log(`Crawler: gagal mengambil ${url} — ${(e as Error).message}`);
      continue;
    }

    const contentType = (res.headers["content-type"] ?? "").toLowerCase();
    if (res.status >= 400) continue;
    if (contentType && !/html|text\/plain|application\/xhtml/i.test(contentType)) continue;

    const pageUrl = res.finalUrl || url;
    result.pages.push(pageUrl);
    const query = queryOf(pageUrl);
    if (query) result.queries.push(query);

    for (const form of parseForms(res.body, pageUrl)) {
      const key = `${form.method} ${form.action} ${form.inputs.map((i) => i.name).sort().join(",")}`;
      if (formKeys.has(key)) continue;
      formKeys.add(key);
      result.forms.push(form);
      if (form.hasPassword) result.loginForms.push(form);
    }

    for (const link of parseLinks(res.body, pageUrl)) {
      if (!sameOrigin(result.origin, link) || SKIP_PATH.test(pathOf(link))) continue;
      if (!linkSet.has(link)) {
        linkSet.add(link);
        result.links.push(link);
      }
      if (ASSET.test(link)) continue;
      if (depth + 1 <= maxDepth && !seen.has(link)) queue.push({ url: link, depth: depth + 1 });
    }

    // GET forms are navigation too: follow their action to discover more pages.
    for (const form of result.forms) {
      if (form.pageUrl !== pageUrl) continue;
      if (form.method !== "GET" || !sameOrigin(result.origin, form.action)) continue;
      if (depth + 1 <= maxDepth && !seen.has(form.action) && !ASSET.test(form.action)) {
        queue.push({ url: form.action, depth: depth + 1 });
      }
    }
  }

  log(
    `Crawler: ${result.pages.length} halaman, ${result.links.length} tautan, ` +
      `${result.forms.length} formulir (${result.loginForms.length} login), ${result.queries.length} URL ber-parameter.`,
  );
  return result;
}