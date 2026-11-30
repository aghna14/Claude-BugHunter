import { OWASP_CATEGORIES } from "@/lib/constants";

/**
 * Client-safe parsers for third-party scan reports. The upload dialog reads the
 * selected file as text, feeds it here, and shows an editable list of findings
 * before saving. Parsing never leaves the browser; the server only receives the
 * normalized findings the user confirmed.
 *
 * Supported formats:
 *  - Tenable Nessus XML (.nessus)
 *  - Burp Suite XML export
 *  - OWASP ZAP XML + JSON export
 *  - Acunetix XML + JSON export
 *  - Nikto JSON / text output
 *  - Generic JSON (any array of finding-like objects)
 *  - Generic CSV with a title/severity/url-like header row
 *
 * PDF, HTML and ZIP reports are kept as attachments but cannot be parsed into
 * structured findings reliably, so the user adds those rows manually.
 */

export type FindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";

export type FindingDraft = {
  title: string;
  severity: FindingSeverity;
  category: string;
  cwe?: string;
  cvss?: number;
  surface?: string;
  description?: string;
  impact?: string;
  evidence?: string;
  remediation?: string;
  reference?: string;
  tags?: string;
};

export type ExternalScanParseResult = {
  ok: boolean;
  /** Human-readable format label, e.g. "Nessus XML". */
  format: string;
  /** EXTERNAL_SCAN_TOOL_META key when the format was recognized. */
  tool?: string;
  findings: FindingDraft[];
  /** Shown to the user; explains why no findings were produced. */
  message?: string;
};

const SEVERITY_ORDER: FindingSeverity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];
const OWASP = new Set(OWASP_CATEGORIES);
const DEFAULT_CATEGORY = "A05:2021 Security Misconfiguration";

/* ------------------------------- helpers -------------------------------- */

function cleanText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function joinNonEmpty(parts: string[], separator = "\n\n"): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const text = cleanText(part);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out.join(separator);
}

function localName(el: Element): string {
  return (el.localName || el.tagName || "").toLowerCase();
}

function attr(el: Element, names: string[]): string {
  for (const name of names) {
    const direct = el.getAttribute?.(name);
    if (direct) return direct.trim();
    const wanted = name.toLowerCase();
    for (const a of Array.from(el.attributes ?? [])) {
      if ((a.localName || a.name).toLowerCase() === wanted && a.value) return a.value.trim();
    }
  }
  return "";
}

function ancestor(el: Element, tag: string): Element | null {
  let node: Element | null = el;
  while (node) {
    if (localName(node) === tag) return node;
    node = node.parentElement;
  }
  return null;
}

/** Builds a lowercase tag -> first texts map for one finding element. */
function textIndex(el: Element): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const all = el.getElementsByTagName("*");
  for (let i = 0; i < all.length; i++) {
    const node = all[i];
    const key = localName(node);
    const text = cleanText(node.textContent ?? "");
    if (!text) continue;
    const arr = map.get(key);
    if (arr) arr.push(text);
    else map.set(key, [text]);
  }
  return map;
}

function pick(index: Map<string, string[]>, names: string[]): string {
  for (const name of names) {
    const values = index.get(name.toLowerCase());
    if (values && values.length) return values[0];
  }
  return "";
}

/* ----------------------------- normalization ---------------------------- */

export function normalizeSeverity(raw: string | number | null | undefined): FindingSeverity {
  if (raw == null) return "INFO";
  const text = String(raw).trim().toLowerCase();
  if (!text) return "INFO";

  if (/crit|kritis/.test(text)) return "CRITICAL";
  if (/high|tinggi|severe/.test(text)) return "HIGH";
  if (/med|sedang|moderate/.test(text)) return "MEDIUM";
  if (/low|rendah|minor|notice/.test(text)) return "LOW";
  if (/info|inform|note|none|unknown/.test(text)) return "INFO";

  if (/^\d+(?:[.,]\d+)?$/.test(text)) {
    const n = Number(text.replace(",", "."));
    if (!Number.isFinite(n)) return "INFO";
    // Decimal values are CVSS scores; bare integers are 0-4 tool severities.
    if (text.includes(".") || text.includes(",")) {
      if (n >= 9) return "CRITICAL";
      if (n >= 7) return "HIGH";
      if (n >= 4) return "MEDIUM";
      if (n > 0) return "LOW";
      return "INFO";
    }
    if (n >= 0 && n <= 4) return SEVERITY_ORDER[4 - n]; // 0=INFO ... 4=CRITICAL
  }
  return "INFO";
}

export function guessOwaspCategory(...parts: string[]): string {
  const text = parts.join(" ").toLowerCase();
  if (!text.trim()) return DEFAULT_CATEGORY;

  if (/ssrf|server[- ]side request/.test(text)) return OWASP_CATEGORIES[9];
  if (/injection|\bsql\b|\bxss\b|cross[- ]site|command|ldap|xpath|\bssti\b|template|\bxxe\b|xml external|deserial|payload/.test(text))
    return OWASP_CATEGORIES[2];
  if (/access control|authoriz|\bidor\b|\bbola\b|privilege|csrf|traversal|path traversal|forced browsing|directory listing/.test(text))
    return OWASP_CATEGORIES[0];
  if (/crypt|tls|\bssl\b|certificate|encrypt|hash|weak cipher|cleartext/.test(text)) return OWASP_CATEGORIES[1];
  if (/outdated|component|library|version|\bcve-\d/.test(text)) return OWASP_CATEGORIES[5];
  if (/integrity|supply chain|unsigned|update/.test(text)) return OWASP_CATEGORIES[7];
  if (/logging|monitor/.test(text)) return OWASP_CATEGORIES[8];
  if (/auth|login|session|password|credential|\bjwt\b|token|cookie|\botp\b|\bmfa\b/.test(text))
    return OWASP_CATEGORIES[6];
  if (/design|business logic|rate limit|brute force/.test(text)) return OWASP_CATEGORIES[3];
  return DEFAULT_CATEGORY;
}

function normalizeCwe(raw: string): string | undefined {
  const text = cleanText(raw);
  if (!text) return undefined;
  const match = text.match(/CWE[-_ ]?(\d{1,5})/i) ?? text.match(/\b(\d{1,5})\b/);
  if (!match) return text.slice(0, 60);
  const id = Number(match[1]);
  if (!id) return undefined;
  return `CWE-${id}`;
}

function parseCvss(raw: string): number | undefined {
  const match = cleanText(raw).match(/\d+(?:[.,]\d+)?/);
  if (!match) return undefined;
  const value = Number(match[0].replace(",", "."));
  if (!Number.isFinite(value) || value < 0 || value > 10) return undefined;
  return Math.round(value * 10) / 10;
}

function normalizeCategory(raw: string, ...context: string[]): string {
  const text = cleanText(raw);
  if (text && OWASP.has(text)) return text;
  // Keep an explicit OWASP-style label even when it is not in our list.
  if (/^A\d{2}:\d{4}\s+/.test(text)) return text;
  return guessOwaspCategory(text, ...context);
}

function finalizeDraft(draft: Partial<FindingDraft> & { title: string }): FindingDraft {
  const title = cleanText(draft.title).slice(0, 300);
  const surface = draft.surface ? cleanText(draft.surface).slice(0, 500) : undefined;
  const description = draft.description ? cleanText(draft.description).slice(0, 8000) : undefined;
  const remediation = draft.remediation ? cleanText(draft.remediation).slice(0, 8000) : undefined;
  return {
    title,
    severity: draft.severity ?? "INFO",
    category: normalizeCategory(draft.category ?? "", title, description ?? "", surface ?? ""),
    cwe: draft.cwe ? normalizeCwe(draft.cwe) : undefined,
    cvss: draft.cvss,
    surface: surface || undefined,
    description: description || undefined,
    impact: draft.impact ? cleanText(draft.impact).slice(0, 8000) : undefined,
    evidence: draft.evidence ? cleanText(draft.evidence).slice(0, 8000) : undefined,
    remediation: remediation || undefined,
    reference: draft.reference ? cleanText(draft.reference).slice(0, 2000) : undefined,
    tags: draft.tags ? cleanText(draft.tags).slice(0, 500) : undefined,
  };
}

function dedupe(findings: FindingDraft[]): FindingDraft[] {
  const seen = new Set<string>();
  const out: FindingDraft[] = [];
  for (const f of findings) {
    if (!f.title) continue;
    const key = `${f.title.toLowerCase()}||${(f.surface ?? "").toLowerCase()}||${f.severity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

/* -------------------------------- XML ----------------------------------- */

function xmlDocument(text: string): Document | null {
  if (typeof DOMParser === "undefined") return null;
  try {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length > 0) return null;
    return doc;
  } catch {
    return null;
  }
}

function allElements(doc: Document): Element[] {
  return Array.from(doc.getElementsByTagName("*"));
}

function onlyOutermost(elements: Element[]): Element[] {
  const set = new Set(elements);
  return elements.filter((el) => {
    let parent = el.parentElement;
    while (parent) {
      if (set.has(parent)) return false;
      parent = parent.parentElement;
    }
    return true;
  });
}

function xmlDraft(el: Element): FindingDraft | null {
  const index = textIndex(el);
  const title =
    pick(index, ["name", "title", "alert", "pluginname", "plugin_name", "vulnerability", "vuln", "issue", "summary", "msg"]) ||
    attr(el, ["name", "pluginName", "title"]);
  if (!title) return null;

  const severityRaw =
    pick(index, ["severity", "risk", "riskfactor", "risk_factor", "riskcode", "riskdesc", "level", "criticality"]) ||
    attr(el, ["severity"]);
  const description = joinNonEmpty([
    pick(index, ["synopsis"]),
    pick(index, ["description", "desc", "details", "detail", "longdescription", "issuebackground", "issue_detail"]),
  ]);
  const remediation = joinNonEmpty([
    pick(index, ["solution", "recommendation", "remediation", "fix", "mitigation"]),
    pick(index, ["remediationbackground", "remediation_detail"]),
  ]);
  const surface = pick(index, [
    "uri",
    "url",
    "hostname",
    "host",
    "target",
    "path",
    "location",
    "endpoint",
    "surface",
    "affected",
    "affectedurl",
    "affects",
  ]);
  const evidence = joinNonEmpty([
    pick(index, ["technicaldetails", "technical_details", "evidence", "proofofconcept", "poc", "pluginoutput", "plugin_output"]),
    pick(index, ["issuedetail", "issue_detail", "request", "response", "attack"]),
  ]);
  const cweRaw = pick(index, ["cwe", "cweid", "cwe_id", "cweid", "vulnerabilityclassifications"]);
  const cvssRaw = pick(index, [
    "cvss3_base_score",
    "cvss_base_score",
    "cvss3",
    "cvss",
    "basescore",
    "base_score",
    "cvss_score",
    "score",
  ]);
  const reference = pick(index, ["references", "reference", "seealso", "see_also", "reflink"]);

  return finalizeDraft({
    title,
    severity: severityRaw ? normalizeSeverity(severityRaw) : "INFO",
    surface: surface || undefined,
    description: description || undefined,
    evidence: evidence || undefined,
    remediation: remediation || undefined,
    cwe: cweRaw || undefined,
    cvss: cvssRaw ? parseCvss(cvssRaw) : undefined,
    reference: reference || undefined,
  });
}

function parseNessus(doc: Document): FindingDraft[] {
  const items = allElements(doc).filter((el) => localName(el) === "reportitem");
  return dedupe(
    items
      .map((el) => {
        const draft = xmlDraft(el);
        if (!draft) return null;
        const hostEl = ancestor(el, "reporthost");
        const host = hostEl ? attr(hostEl, ["name"]) : "";
        const port = attr(el, ["port"]);
        const svc = attr(el, ["svc_name", "svc"]);
        if (host) draft.surface = `${host}${port ? `:${port}` : ""}${svc ? ` (${svc})` : ""}`;
        const severityAttr = attr(el, ["severity"]);
        if (severityAttr) draft.severity = normalizeSeverity(severityAttr);
        const plugin = attr(el, ["pluginName", "pluginname"]);
        if (plugin) draft.title = cleanText(plugin).slice(0, 300);
        draft.tags = "Nessus";
        return draft;
      })
      .filter((f): f is FindingDraft => Boolean(f)),
  );
}

function parseBurp(doc: Document): FindingDraft[] {
  const issues = allElements(doc).filter((el) => localName(el) === "issue");
  return dedupe(
    issues
      .map((el) => {
        const draft = xmlDraft(el);
        if (!draft) return null;
        const index = textIndex(el);
        const host = pick(index, ["host"]);
        const path = pick(index, ["path", "location"]);
        if (host) {
          const normalizedPath = path && path !== host ? path : "";
          draft.surface = `${host}${normalizedPath}`;
        }
        draft.tags = "Burp Suite";
        return draft;
      })
      .filter((f): f is FindingDraft => Boolean(f)),
  );
}

function parseZapXml(doc: Document): FindingDraft[] {
  const items = allElements(doc).filter((el) => localName(el) === "alertitem");
  return dedupe(
    items
      .map((el) => {
        const draft = xmlDraft(el);
        if (!draft) return null;
        const index = textIndex(el);
        const riskCode = pick(index, ["riskcode"]);
        if (riskCode) draft.severity = normalizeSeverity(riskCode);
        const uri = pick(index, ["uri"]);
        if (uri) draft.surface = uri;
        draft.tags = "OWASP ZAP";
        return draft;
      })
      .filter((f): f is FindingDraft => Boolean(f)),
  );
}

function parseAcunetixXml(doc: Document): FindingDraft[] {
  const candidates = new Set(["reportitem", "vulnerability", "issue"]);
  const items = onlyOutermost(allElements(doc).filter((el) => candidates.has(localName(el))));
  return dedupe(
    items
      .map((el) => {
        const draft = xmlDraft(el);
        if (!draft) return null;
        const index = textIndex(el);
        const cvss = pick(index, ["cvss3", "cvss", "basescore", "base_score"]);
        if (cvss) draft.cvss = parseCvss(cvss);
        draft.tags = "Acunetix";
        return draft;
      })
      .filter((f): f is FindingDraft => Boolean(f)),
  );
}

function parseGenericXml(doc: Document): FindingDraft[] {
  const candidates = new Set(["reportitem", "vulnerability", "finding", "issue", "alertitem", "entry", "result"]);
  const items = onlyOutermost(allElements(doc).filter((el) => candidates.has(localName(el))));
  return dedupe(
    items
      .map((el) => xmlDraft(el))
      .filter((f): f is FindingDraft => Boolean(f && (f.description || f.surface || f.severity !== "INFO"))),
  );
}

/* -------------------------------- JSON ---------------------------------- */

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectLookup(obj: JsonObject): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [key, value] of Object.entries(obj)) {
    map.set(key.toLowerCase().replace(/[^a-z0-9]/g, ""), value);
  }
  return map;
}

function jsonPick(map: Map<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    const key = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (map.has(key)) return map.get(key);
  }
  return undefined;
}

function stringValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return cleanText(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const parts = value.map(stringValue).filter(Boolean);
    return parts[0] ?? "";
  }
  if (isObject(value)) {
    for (const key of ["uri", "url", "name", "title", "value", "text", "host", "path"]) {
      const nested = value[key];
      const text = stringValue(nested);
      if (text) return text;
    }
  }
  return "";
}

function looksLikeFinding(obj: JsonObject): boolean {
  const map = objectLookup(obj);
  // Keys that only appear on a real finding/alert (never on a site/host wrapper,
  // whose `@name` would otherwise normalize to a plain "name").
  const specific = jsonPick(map, [
    "alert",
    "pluginname",
    "plugin",
    "vulnerability",
    "vuln",
    "issue",
    "finding",
    "check",
    "title",
    "msg",
    "message",
  ]);
  const severity = jsonPick(map, ["severity", "risk", "riskcode", "riskdesc", "level", "criticality"]);
  const detail = jsonPick(map, [
    "description",
    "desc",
    "details",
    "detail",
    "solution",
    "remediation",
    "evidence",
    "cvss",
    "instances",
    "instance",
    "url",
    "uri",
  ]);
  // A wrapper object (e.g. a ZAP site with @name/@host) has a name-like key and a
  // host/url but no severity and no alert-specific key, so it is rejected here
  // and its children are visited instead.
  return Boolean((specific || severity) && (severity || detail));
}

function jsonObjectToDraft(obj: JsonObject, toolHint: string): FindingDraft | null {
  const map = objectLookup(obj);
  const title = stringValue(
    jsonPick(map, [
      "title",
      "name",
      "alert",
      "pluginname",
      "plugin",
      "vulnerability",
      "vuln",
      "issue",
      "msg",
      "message",
      "summary",
    ]),
  );
  if (!title) return null;

  const severityRaw = jsonPick(map, ["severity", "risk", "riskcode", "riskdesc", "level", "criticality"]);
  const description = joinNonEmpty([
    stringValue(jsonPick(map, ["synopsis"])),
    stringValue(jsonPick(map, ["description", "desc", "details", "detail", "message", "summary", "info"])),
  ]);
  const remediation = joinNonEmpty([
    stringValue(jsonPick(map, ["remediation", "solution", "recommendation", "fix", "mitigation"])),
  ]);
  const surface = stringValue(
    jsonPick(map, [
      "surface",
      "url",
      "uri",
      "endpoint",
      "host",
      "target",
      "location",
      "path",
      "affectedurl",
      "affected_url",
      "affected",
      "instance",
      "instances",
    ]),
  );
  const cweRaw = stringValue(jsonPick(map, ["cwe", "cweid", "cweid", "cwe_id"]));
  const cvssRaw = stringValue(jsonPick(map, ["cvss", "cvss3", "cvssscore", "cvss3base", "basescore", "score"]));
  const evidence = joinNonEmpty([
    stringValue(jsonPick(map, ["evidence", "proof", "poc", "request", "response", "attack", "detail"])),
  ]);
  const reference = stringValue(jsonPick(map, ["reference", "references", "ref", "link", "seealso"]));
  const tags = stringValue(jsonPick(map, ["tags", "type", "family", "pluginfamily"]));

  return finalizeDraft({
    title,
    severity: severityRaw != null ? normalizeSeverity(severityRaw as string | number) : "INFO",
    surface: surface || undefined,
    description: description || undefined,
    evidence: evidence || undefined,
    remediation: remediation || undefined,
    cwe: cweRaw || undefined,
    cvss: cvssRaw ? parseCvss(cvssRaw) : undefined,
    reference: reference || undefined,
    tags: [toolHint, tags].filter(Boolean).join(", ") || undefined,
  });
}

function collectJsonFindingObjects(data: unknown): JsonObject[] {
  const out: JsonObject[] = [];
  const seen = new Set<unknown>();

  const visit = (node: unknown, depth: number) => {
    if (depth > 8 || node == null) return;
    if (Array.isArray(node)) {
      if (seen.has(node)) return;
      seen.add(node);
      for (const item of node) {
        if (isObject(item) && looksLikeFinding(item)) out.push(item);
        else visit(item, depth + 1);
      }
      return;
    }
    if (isObject(node)) {
      if (seen.has(node)) return;
      seen.add(node);
      if (looksLikeFinding(node)) {
        out.push(node);
        return;
      }
      for (const value of Object.values(node)) visit(value, depth + 1);
    }
  };

  visit(data, 0);
  return out;
}

function parseJson(text: string): { findings: FindingDraft[]; tool?: string; format: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { findings: [], format: "JSON" };
  }

  const lower = text.toLowerCase();
  let tool: string | undefined;
  if (lower.includes("acunetix")) tool = "ACUNETIX";
  else if (lower.includes("owasp") || lower.includes("zap")) tool = "ZAP";
  else if (lower.includes("burp")) tool = "BURP";
  else if (lower.includes("nessus")) tool = "NESSUS";
  else if (lower.includes("nikto")) tool = "NIKTO";

  const toolHint = tool ? tool.charAt(0) + tool.slice(1).toLowerCase() : "Eksternal";
  const objects = collectJsonFindingObjects(data);
  const findings = dedupe(
    objects.map((obj) => jsonObjectToDraft(obj, toolHint)).filter((f): f is FindingDraft => Boolean(f)),
  );
  return { findings, tool, format: `${tool ?? "Generic"} JSON` };
}

/* --------------------------------- CSV ---------------------------------- */

function splitCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function detectDelimiter(line: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch] += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function parseCsv(text: string): FindingDraft[] {
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rows = splitCsvRows(text, delimiter);
  if (rows.length < 2) return [];

  const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const header = new Map<string, number>();
  rows[0].forEach((cell, i) => header.set(normal(cell), i));

  const col = (row: string[], aliases: string[]): string => {
    for (const alias of aliases) {
      const index = header.get(normal(alias));
      if (index != null) return (row[index] ?? "").trim();
    }
    return "";
  };

  const titleAliases = ["title", "name", "vulnerability", "issue", "alert", "finding", "plugin name", "pluginname", "nama", "temuan"];
  const hasTitle = titleAliases.some((a) => header.has(normal(a)));
  if (!hasTitle) return [];

  const out: FindingDraft[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const title = col(row, titleAliases);
    if (!title) continue;
    const severity = col(row, ["severity", "risk", "level", "criticality", "risk level", "risklevel", "keparahan", "tingkat"]);
    const surface = col(row, ["url", "uri", "surface", "endpoint", "host", "target", "location", "path", "affected", "alamat"]);
    const description = col(row, ["description", "desc", "details", "detail", "message", "summary", "keterangan"]);
    const remediation = col(row, ["remediation", "solution", "recommendation", "fix", "mitigation", "rekomendasi"]);
    const cwe = col(row, ["cwe", "cweid", "cwe id"]);
    const cvss = col(row, ["cvss", "cvss3", "cvss score", "score", "skor"]);
    const evidence = col(row, ["evidence", "proof", "poc", "request", "response"]);
    const reference = col(row, ["reference", "references", "referensi"]);

    out.push(
      finalizeDraft({
        title,
        severity: severity ? normalizeSeverity(severity) : "INFO",
        surface: surface || undefined,
        description: description || undefined,
        remediation: remediation || undefined,
        cwe: cwe || undefined,
        cvss: cvss ? parseCvss(cvss) : undefined,
        evidence: evidence || undefined,
        reference: reference || undefined,
        tags: "CSV",
      }),
    );
  }
  return dedupe(out);
}

/* --------------------------------- TXT ---------------------------------- */

function parseNiktoText(text: string): FindingDraft[] {
  const out: FindingDraft[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("+")) continue;
    const body = line.replace(/^\+\s*/, "").trim();
    if (!body) continue;
    const match = body.match(/^(\S+):\s*(.+)$/);
    const surface = match ? match[1] : "";
    const title = match ? match[2] : body;
    if (title.length < 4) continue;
    out.push(
      finalizeDraft({
        title,
        severity: /OSVDB|CVE-|vulnerab|injection|xss|sql/i.test(title) ? "MEDIUM" : "INFO",
        surface: surface || undefined,
        description: body,
        tags: "Nikto",
      }),
    );
  }
  return dedupe(out);
}

/* ------------------------------- dispatch ------------------------------- */

function detectXmlFormat(text: string): "nessus" | "zap" | "burp" | "acunetix" | "generic" {
  const lower = text.toLowerCase();
  // Check explicit product markers before structural hints so a report that
  // happens to contain a shared element name is not misattributed.
  if (lower.includes("nessusclientdata")) return "nessus";
  if (lower.includes("owaspzapreport") || lower.includes("<alertitem")) return "zap";
  if (lower.includes("acunetix") || lower.includes("<scangroup")) return "acunetix";
  if (lower.includes("<issues") && lower.includes("issuebackground")) return "burp";
  if (lower.includes("<reportitem") && lower.includes("pluginname")) return "nessus";
  if (lower.includes("<reportitem") && lower.includes("<severity")) return "acunetix";
  return "generic";
}

function detectToolKey(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (lower.includes("nessus")) return "NESSUS";
  if (lower.includes("acunetix")) return "ACUNETIX";
  if (lower.includes("owaspzap") || lower.includes("zap")) return "ZAP";
  if (lower.includes("burp")) return "BURP";
  if (lower.includes("nikto")) return "NIKTO";
  return undefined;
}

export function parseExternalReport(input: { fileName: string; text?: string | null }): ExternalScanParseResult {
  const fileName = input.fileName || "";
  const ext = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase() : "";
  const text = input.text ?? "";

  if (!text.trim()) {
    return {
      ok: false,
      format: ext ? ext.toUpperCase() : "Berkas",
      findings: [],
      message: "Berkas tidak dapat dibaca sebagai teks. Tambahkan temuan secara manual.",
    };
  }

  const trimmed = text.trimStart();

  // JSON (or a JSON payload with a non-.json extension).
  if (ext === "json" || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const result = parseJson(text);
    return {
      ok: result.findings.length > 0,
      format: result.format,
      tool: result.tool,
      findings: result.findings,
      message: result.findings.length
        ? undefined
        : "JSON terbaca tetapi tidak ada daftar temuan yang dikenali. Tambahkan temuan secara manual.",
    };
  }

  // XML / Nessus / Burp / ZAP / Acunetix.
  if (trimmed.startsWith("<") || ext === "xml" || ext === "nessus") {
    const doc = xmlDocument(text);
    if (!doc) {
      return {
        ok: false,
        format: ext ? ext.toUpperCase() : "XML",
        findings: [],
        message: "XML tidak dapat diurai (mungkin rusak atau berupa HTML). Tambahkan temuan secara manual.",
      };
    }
    const format = detectXmlFormat(text);
    const tool = detectToolKey(text);
    let findings: FindingDraft[] = [];
    if (format === "nessus") findings = parseNessus(doc);
    else if (format === "burp") findings = parseBurp(doc);
    else if (format === "zap") findings = parseZapXml(doc);
    else if (format === "acunetix") findings = parseAcunetixXml(doc);
    if (!findings.length) findings = parseGenericXml(doc);
    return {
      ok: findings.length > 0,
      format: `${tool ?? format} XML`,
      tool,
      findings,
      message: findings.length ? undefined : "XML terbaca tetapi tidak ada temuan yang dikenali. Tambahkan temuan secara manual.",
    };
  }

  // CSV.
  if (ext === "csv" || /[,;\t|]/.test(text.split(/\r?\n/)[0] ?? "")) {
    const findings = parseCsv(text);
    if (findings.length) {
      return { ok: true, format: "CSV", findings };
    }
    return {
      ok: false,
      format: "CSV",
      findings: [],
      message: "CSV tidak memiliki kolom judul/severity yang dikenali. Tambahkan temuan secara manual.",
    };
  }

  // Nikto text output.
  if (/nikto/i.test(text) || /(^|\n)\+\s+\S+:/.test(text)) {
    const findings = parseNiktoText(text);
    return {
      ok: findings.length > 0,
      format: "Nikto / teks",
      tool: "NIKTO",
      findings,
      message: findings.length ? undefined : "Teks terbaca tetapi tidak ada baris temuan Nikto. Tambahkan temuan secara manual.",
    };
  }

  return {
    ok: false,
    format: ext ? ext.toUpperCase() : "Teks",
    findings: [],
    message:
      "Format berkas ini tidak dapat diurai otomatis. Berkas tetap tersimpan sebagai lampiran — tambahkan temuan secara manual agar ikut masuk ke daftar kerentanan.",
  };
}

/** Helper used by the upload form to keep the severity summary in sync. */
export function countSeverities(findings: FindingDraft[]): Record<FindingSeverity, number> {
  const counts: Record<FindingSeverity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}