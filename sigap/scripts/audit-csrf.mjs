import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE = "http://localhost:3000";
const ACTION = "6036c83b05981851a3b2ee9828f1928c42fed184b1";
const STATE_TREE = encodeURIComponent('["",{"children":["login",{"children":["__PAGE__",{},null,null,0]},null,null,0]},null,null,16]');

function multipart(email, password) {
  const b = "----WebKitFormBoundary" + crypto.randomBytes(8).toString("hex");
  const fields = [
    ["_1_$ACTION_REF_1", ""],
    ["_1_$ACTION_1:0", `{"id":"${ACTION}","bound":"$@1"}`],
    ["_1_$ACTION_1:1", "[{}]"],
    ["_1_$ACTION_KEY", crypto.randomBytes(16).toString("hex")],
    ["_1_email", email],
    ["_1_password", password],
    ["_1_remember", "on"],
    ["0", '[{},"$K1"]'],
  ];
  let body = "";
  for (const [n, v] of fields) body += `--${b}\r\nContent-Disposition: form-data; name="${n}"\r\n\r\n${v}\r\n`;
  body += `--${b}--\r\n`;
  return { body, contentType: `multipart/form-data; boundary=${b}` };
}

async function login(email, password, origin = BASE) {
  const { body, contentType } = multipart(email, password);
  const res = await fetch(BASE + "/login", {
    method: "POST",
    headers: { accept: "text/x-component", "content-type": contentType, "next-action": ACTION, "next-router-state-tree": STATE_TREE, origin },
    body,
    redirect: "manual",
  });
  const text = await res.text();
  const err = (text.match(/"error":"([^"]+)"/) || [])[1] || null;
  return { status: res.status, error: err, bodyHead: text.slice(0, 80).replace(/\s+/g, " ") };
}

const inactive = await prisma.user.findFirst({ where: { isActive: false }, select: { email: true, name: true } });

const results = {
  // 1) CSRF: cross-site Origin
  crossOriginOrigin_evil: await login("admin@ciamiskab.go.id", "x", "https://evil.example"),
  // 2) user enumeration: unknown email vs wrong password for known email
  unknownEmail: await login("nobody-" + crypto.randomBytes(3).toString("hex") + "@example.com", "x"),
  knownEmailWrongPass: await login("admin@ciamiskab.go.id", "x"),
  // 3) inactive account (if any)
  inactiveUser: inactive ? { email: inactive.email, result: await login(inactive.email, "x") } : "no inactive user seeded",
};

console.log(JSON.stringify(results, null, 2));
await prisma.$disconnect();
