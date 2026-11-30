import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import fs from "node:fs";

const prisma = new PrismaClient();
const base = process.env.SMOKE_BASE ?? "http://localhost:3000";
const timeout = () => AbortSignal.timeout(120_000);

const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "linmas-dev-secret");
const admin = await prisma.user.findFirst({ where: { role: "SUPER_ADMIN" } });
if (!admin) throw new Error("no admin user");

const token = await new SignJWT({ uid: admin.id, tv: admin.tokenVersion })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuedAt()
  .setExpirationTime("7d")
  .sign(secret);
const cookie = `linmas_session=${token}`;

const app = await prisma.application.findFirst({ where: { url: { not: null } } });
const vuln = await prisma.vulnerability.findFirst();
const cert = await prisma.certificate.findFirst();

const pages = [
  "/",
  "/vulnerabilities",
  `/vulnerabilities/${vuln.id}`,
  "/applications",
  "/applications/new",
  `/applications/${app.id}`,
  "/submissions",
  "/assessments",
  "/certificates",
  `/certificates/${cert.id}`,
  "/opds",
  "/reports",
  "/external-scans",
  "/users",
  "/settings",
  "/notifications",
];

const results = [];
for (const path of pages) {
  try {
    const res = await fetch(base + path, { headers: { cookie }, redirect: "manual", signal: timeout() });
    const body = await res.text();
    results.push({ path, status: res.status, len: body.length, bad: /Application error|Internal Server Error/i.test(body) });
  } catch (e) {
    results.push({ path, status: "ERR", error: String(e) });
  }
}

const publicPages = [`/verify/${cert.code}`, "/login"];
for (const path of publicPages) {
  try {
    const res = await fetch(base + path, { signal: timeout() });
    const body = await res.text();
    results.push({ path, status: res.status, len: body.length, bad: /Application error|Internal Server Error/i.test(body) });
  } catch (e) {
    results.push({ path, status: "ERR", error: String(e) });
  }
}

const assets = [
  { path: `/api/watermark/${cert.code}?format=svg`, file: "wm.svg", type: "image/svg+xml" },
  { path: `/api/watermark/${cert.code}?format=png`, file: "wm.png", type: "image/png" },
  { path: `/api/reports/vulnerabilities`, file: "rekap-vuln.pdf", type: "application/pdf" },
  { path: `/api/reports/vulnerability/${vuln.id}`, file: "vuln.pdf", type: "application/pdf" },
  { path: `/api/reports/application/${app.id}`, file: "app.pdf", type: "application/pdf" },
  { path: "/api/reports/applications", file: "apps.pdf", type: "application/pdf" },
  { path: "/api/reports/certificates", file: "certs.pdf", type: "application/pdf" },
  { path: "/api/reports/external-scans", file: "ext-scans.pdf", type: "application/pdf" },
];

const assetResults = [];
for (const a of assets) {
  try {
    const res = await fetch(base + a.path, { headers: { cookie }, signal: timeout() });
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(`C:/Users/asusr/AppData/Local/Temp/opencode/${a.file}`, buf);
    assetResults.push({
      path: a.path,
      status: res.status,
      type: res.headers.get("content-type"),
      bytes: buf.length,
      magic: buf.subarray(0, 5).toString("latin1").replace(/[^a-zA-Z%]/g, "."),
    });
  } catch (e) {
    assetResults.push({ path: a.path, status: "ERR", error: String(e) });
  }
}

console.log(JSON.stringify({ pages: results, assets: assetResults }, null, 2));
await prisma.$disconnect();