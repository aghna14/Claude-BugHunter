/* End-to-end verification for Phases 3-6 against a local deliberately-vulnerable fixture. */
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const { PrismaClient } = require("@prisma/client");

// ---- load .env (SESSION_SECRET) ----
const envRaw = fs.readFileSync(path.join(__dirname, ".env"), "utf8");
const SESSION_SECRET = (envRaw.match(/^SESSION_SECRET\s*=\s*"?([^"\r\n]*)"?/m) || [])[1] || "";
if (!SESSION_SECRET) throw new Error("SESSION_SECRET not found in .env");

const KEY = crypto
  .createHash("sha256")
  .update(Buffer.from(SESSION_SECRET))
  .update("sigap-scan-identity-v1")
  .digest();
function encryptJson(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const enc = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(value), "utf8")), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

const prisma = new PrismaClient();
const BASE = "http://localhost:3000";
const PORT = 4100;
const ORIGIN = `http://localhost:${PORT}`;

// ---- deliberately vulnerable fixture ----
function page(body) {
  return `<!doctype html><html><head><title>fixture</title></head><body>${body}</body></html>`;
}
function isAuthed(req) {
  return (req.headers.cookie || "").includes("sid=secret");
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, ORIGIN);
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
    res.end(body);
  };

  if (req.method === "GET" && url.pathname === "/") {
    return send(
      200,
      page(`<h1>Home</h1>
        <a href="/search?q=hello">Cari</a>
        <a href="/item?id=1">Item</a>
        <a href="/login">Masuk</a>
        <form action="/search" method="get"><input name="q" value="hello"><button>Cari</button></form>`),
    );
  }
  if (req.method === "GET" && url.pathname === "/search") {
    const q = url.searchParams.get("q") ?? "";
    return send(200, page(`<h1>Hasil</h1><p>${q}</p>`)); // reflects RAW -> XSS
  }
  if (req.method === "GET" && url.pathname === "/item") {
    const id = url.searchParams.get("id") ?? "";
    if (id.includes("'")) {
      return send(
        200,
        page(`<h1>Error</h1><p>You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${id}'</p>`),
      );
    }
    return send(200, page(`<h1>Item ${id}</h1>`));
  }
  if (req.method === "GET" && url.pathname === "/login") {
    return send(200, page(`<h1>Login</h1><form action="/login" method="post">
      <input name="username" type="text"><input name="password" type="password"><button>Masuk</button></form>`));
  }
  if (req.method === "POST" && url.pathname === "/login") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const params = new URLSearchParams(raw);
      if (params.get("username") === "admin" && params.get("password") === "secret") {
        res.writeHead(302, { location: "/dashboard", "set-cookie": "sid=secret; Path=/; HttpOnly" });
        return res.end();
      }
      return send(200, page(`<h1>Login</h1><p>invalid</p>`));
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/dashboard") {
    if (!isAuthed(req)) return send(302, "", { location: "/login" });
    return send(200, page(`<h1>Dashboard</h1><a href="/admin/search?q=1">Admin search</a>`));
  }
  if (req.method === "GET" && url.pathname === "/admin/search") {
    if (!isAuthed(req)) return send(401, "unauthorized");
    const q = url.searchParams.get("q") ?? "";
    return send(200, page(`<h1>Admin</h1><p>${q}</p>`)); // raw -> XSS, but only when authed
  }
  return send(404, "not found");
});

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  await new Promise((r) => server.listen(PORT, r));
  console.log("FIXTURE listening", ORIGIN);

  // snapshot config + enable the phases under test
  const before = await prisma.scannerConfig.findUnique({ where: { id: "global" } });
  await prisma.scannerConfig.upsert({
    where: { id: "global" },
    update: {
      enableCrawl: true,
      crawlMaxPages: 20,
      crawlMaxDepth: 3,
      enableActiveTesting: true,
      activeMaxProbes: 60,
      enableAuthScan: true,
      enableHeadless: true,
      requestDelayMs: 20,
      enableOpenapi: false,
      enablePlatform: false,
      enableSecrets: false,
      enableNuclei: false,
    },
    create: {
      id: "global",
      enableCrawl: true,
      enableActiveTesting: true,
      enableAuthScan: true,
      enableHeadless: true,
      requestDelayMs: 20,
    },
  });

  const opd = await prisma.opd.findFirst({ select: { id: true } });
  const stamp = Date.now();
  const app = await prisma.application.create({
    data: { name: `Phase Test ${stamp}`, url: ORIGIN + "/", environment: "DEVELOPMENT", opdId: opd.id, allowActiveScan: true },
  });
  const job = await prisma.scanJob.create({
    data: {
      code: `SCAN-PHASE-${stamp}`,
      status: "QUEUED",
      profile: "DEEP",
      purpose: "MANUAL",
      target: ORIGIN + "/",
      engine: "builtin",
      applicationId: app.id,
      consentedAt: new Date(),
      options: JSON.stringify({
        profile: "DEEP",
        login: encryptJson({
          loginUrl: ORIGIN + "/login",
          usernameField: "username",
          passwordField: "password",
          username: "admin",
          password: "secret",
        }),
      }),
    },
  });
  console.log("JOB", job.id);

  const token = fs.readFileSync(path.join(process.env.TEMP, "sigap_token.txt"), "utf8").trim();
  const headers = { Cookie: `sigap_session=${token}` };
  const run = await fetch(`${BASE}/api/scans/${job.id}/run`, { method: "POST", headers });
  console.log("run:", run.status, (await run.text()).slice(0, 80));

  let final = null;
  for (let i = 0; i < 180; i++) {
    await sleep(1000);
    const s = await fetch(`${BASE}/api/scans/${job.id}`, { headers });
    const j = await s.json();
    if (["DONE", "FAILED", "CANCELLED"].includes(j.status)) {
      final = j;
      break;
    }
  }
  if (!final) throw new Error("scan timeout");
  console.log("FINAL", final.status, "findings", final.findingsCount);

  const row = await prisma.scanJob.findUnique({ where: { id: job.id }, select: { log: true, options: true } });
  const log = row.log || "";
  const checks = {
    "crawler ran": /Crawler: \d+ halaman/.test(log),
    "login ok": log.includes("login berhasil"),
    "auth-login module": log.includes("auth-login") || log.includes("Scan ber-autentikasi: login berhasil"),
    "injection ran": log.includes("Uji injeksi aktif:"),
    "headless ran": log.includes("Headless browser:"),
    "creds cleared": !/\"login\"/.test(row.options || ""),
  };

  const vulns = await prisma.vulnerability.findMany({
    where: { scanJobId: job.id },
    select: { title: true, severity: true, fingerprint: true, tags: true, surface: true },
  });
  console.log("VULNS", vulns.length);
  for (const v of vulns) console.log("  -", v.severity, "|", v.title, "|", (v.surface || "").slice(0, 60));
  const titles = vulns.map((v) => v.title).join(" | ");
  checks["reflected XSS found"] = /Reflected XSS/.test(titles);
  checks["SQLi found"] = /Injeksi SQL/.test(titles);
  checks["authenticated surface tested"] = vulns.some((v) => (v.surface || "").includes("/admin/search"));
  checks["headless XSS found"] = /DOM\/Reflected XSS/.test(titles);

  console.log("\n=== CHECKS ===");
  for (const [k, v] of Object.entries(checks)) console.log(v ? "PASS" : "FAIL", "-", k);

  // cleanup
  await prisma.vulnerability.deleteMany({ where: { applicationId: app.id } });
  await prisma.scanJob.deleteMany({ where: { applicationId: app.id } });
  await prisma.application.delete({ where: { id: app.id } });
  if (before) await prisma.scannerConfig.update({ where: { id: "global" }, data: { ...before, id: undefined } }).catch(() => {});
  else await prisma.scannerConfig.delete({ where: { id: "global" } }).catch(() => {});
  console.log("CLEANED");
  const failed = Object.values(checks).filter((v) => !v).length;
  server.close();
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error("FAIL", e);
  try { server.close(); } catch {}
  try { await prisma.$disconnect(); } catch {}
  process.exit(1);
});