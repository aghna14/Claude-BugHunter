import crypto from "node:crypto";

const BASE = "http://localhost:3000";
const ACTION = "6036c83b05981851a3b2ee9828f1928c42fed184b1";
const STATE_TREE = encodeURIComponent(
  '["",{"children":["login",{"children":["__PAGE__",{},null,null,0]},null,null,0]},null,null,16]',
);

function multipart(email, password) {
  const b = "----WebKitFormBoundary" + crypto.randomBytes(8).toString("hex");
  const key = crypto.randomBytes(16).toString("hex");
  const fields = [
    ["_1_$ACTION_REF_1", ""],
    ["_1_$ACTION_1:0", `{"id":"${ACTION}","bound":"$@1"}`],
    ["_1_$ACTION_1:1", "[{}]"],
    ["_1_$ACTION_KEY", key],
    ["_1_email", email],
    ["_1_password", password],
    ["_1_remember", "on"],
    ["0", '[{},"$K1"]'],
  ];
  let body = "";
  for (const [name, value] of fields) {
    body += `--${b}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
  }
  body += `--${b}--\r\n`;
  return { body, contentType: `multipart/form-data; boundary=${b}` };
}

async function login(email, password) {
  const { body, contentType } = multipart(email, password);
  const t0 = performance.now();
  const res = await fetch(BASE + "/login", {
    method: "POST",
    headers: {
      accept: "text/x-component",
      "content-type": contentType,
      "next-action": ACTION,
      "next-router-state-tree": STATE_TREE,
      origin: BASE,
    },
    body,
    redirect: "manual",
  });
  const text = await res.text();
  const ms = Math.round(performance.now() - t0);
  const err = /Email atau password salah|dinonaktifkan/.test(text);
  const ok = /`\$@\d+`|^\d+:\[/m.test(text) && !err && res.status === 200 && !/error\\?":/.test(text);
  return { status: res.status, ms, outcome: err ? "rejected" : ok ? "SUCCESS" : "other", setCookie: res.headers.get("set-cookie") ? "yes" : "no", bodyHead: text.slice(0, 90).replace(/\s+/g, " ") };
}

const attempts = [];
for (let i = 1; i <= 25; i++) attempts.push(await login("admin@ciamiskab.go.id", "wrongpass-" + i));

const statuses = {};
for (const a of attempts) statuses[a.status] = (statuses[a.status] || 0) + 1;
const throttled = attempts.filter((a) => a.status === 429 || a.outcome === "locked");

// is the account locked out after 25 failures?
const afterLockout = await login("admin@ciamiskab.go.id", "Admin#123");

console.log(JSON.stringify({
  totalAttempts: attempts.length,
  statusCounts: statuses,
  anyThrottleOrLockout: throttled.length,
  distinctOutcomes: [...new Set(attempts.map((a) => a.outcome))],
  msMin: Math.min(...attempts.map((a) => a.ms)),
  msMax: Math.max(...attempts.map((a) => a.ms)),
  correctPasswordAfter25Failures: afterLockout,
}, null, 2));
