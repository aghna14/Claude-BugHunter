import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const prisma = new PrismaClient();
const base = "http://localhost:3000";
const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "linmas-dev-secret");

async function token(uid) {
  return new SignJWT({ uid }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret);
}

const disdik = await prisma.user.findUnique({ where: { email: "disdik@ciamiskab.go.id" } });
const admin = await prisma.user.findUnique({ where: { email: "admin@ciamiskab.go.id" } });

// find an application belonging to a DIFFERENT opd than disdik
const otherApp = await prisma.application.findFirst({
  where: { opdId: { not: disdik.opdId } },
  include: { opd: true, certificate: true },
});
const otherVuln = await prisma.vulnerability.findFirst({
  where: { application: { opdId: { not: disdik.opdId } } },
});
const otherCert = await prisma.certificate.findFirst({
  where: { application: { opdId: { not: disdik.opdId } } },
});
// disdik's own app (should be allowed)
const ownApp = await prisma.application.findFirst({ where: { opdId: disdik.opdId } });

const disdikCookie = `linmas_session=${await token(disdik.id)}`;
const adminCookie = `linmas_session=${await token(admin.id)}`;
const badCookie = "linmas_session=" + (await token(admin.id)).slice(0, -2) + "xx";

const SEC_HEADERS = ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "strict-transport-security", "permissions-policy", "x-powered-by", "set-cookie"];

async function probe(label, path, cookie) {
  try {
    const res = await fetch(base + path, {
      headers: cookie ? { cookie } : {},
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
    const body = await res.text();
    const hdrs = {};
    for (const h of SEC_HEADERS) if (res.headers.get(h)) hdrs[h] = res.headers.get(h);
    return { label, path, status: res.status, location: res.headers.get("location") || undefined, len: body.length, leaked: /Dinas|SIMPEG|SIBANSOS|SIPERIKAN|opd|Kerentanan/i.test(body) ? "has-app-content" : "no-app-content", ...hdrs };
  } catch (e) {
    return { label, path, error: String(e) };
  }
}

const cfg = {
  disdikOpd: disdik.opdId,
  otherOpd: { id: otherApp.opdId, name: otherApp.opd.name },
  otherApp: { id: otherApp.id, name: otherApp.name, code: otherApp.certificate?.code },
  otherVuln: otherVuln?.id,
  otherCert: otherCert?.id,
  ownApp: ownApp?.id,
};

const out = [];
// 1) anonymous
out.push(await probe("anon", "/api/reports/vulnerabilities", null));
out.push(await probe("anon", "/api/search?q=din", null));
out.push(await probe("anon", "/api/reports/application/" + otherApp.id, null));
// 2) headers on pages
out.push(await probe("admin", "/", adminCookie));
out.push(await probe("anon", "/login", null));
out.push(await probe("anon", "/verify/NO-SUCH-CODE", null));
// 3) OPD horizontal — other OPD resources
out.push(await probe("opd-H", "/applications/" + otherApp.id, disdikCookie));
out.push(await probe("opd-H", "/vulnerabilities/" + otherVuln.id, disdikCookie));
out.push(await probe("opd-H", "/certificates/" + otherCert.id, disdikCookie));
out.push(await probe("opd-H", "/api/reports/application/" + otherApp.id, disdikCookie));
out.push(await probe("opd-H", "/api/reports/vulnerability/" + otherVuln.id, disdikCookie));
// 4) OPD vertical — admin-only pages
out.push(await probe("opd-V", "/opds", disdikCookie));
out.push(await probe("opd-V", "/users", disdikCookie));
// 5) disdik own app (control — should be 200)
out.push(await probe("opd-own", "/applications/" + ownApp.id, disdikCookie));
// 6) tampered session
out.push(await probe("tampered", "/", badCookie));

console.log(JSON.stringify({ cfg, results: out }, null, 2));
await prisma.$disconnect();
