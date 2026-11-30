const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const base = "http://localhost:3000";
const headers = { Cookie: `sigap_session=${process.env.TOKEN}` };

async function createJob(applicationId, code) {
  return prisma.scanJob.create({
    data: {
      code,
      status: "QUEUED",
      profile: "PASSIVE",
      purpose: "MANUAL",
      target: "http://localhost:3000/",
      engine: "builtin",
      applicationId,
      consentedAt: new Date(),
    },
  });
}

async function runAndWait(id, label) {
  const r = await fetch(`${base}/api/scans/${id}/run`, { method: "POST", headers });
  console.log(label, "run:", r.status, (await r.text()).slice(0, 80));
  for (let i = 0; i < 120; i++) {
    await new Promise((res) => setTimeout(res, 1000));
    const s = await fetch(`${base}/api/scans/${id}`, { headers });
    const j = await s.json();
    if (["DONE", "FAILED", "CANCELLED"].includes(j.status)) {
      console.log(label, "final:", j.status, "findings:", j.findingsCount);
      return j;
    }
  }
  throw new Error(`${label} timeout`);
}

(async () => {
  const opd = await prisma.opd.findFirst({ select: { id: true } });
  const stamp = Date.now();
  const app = await prisma.application.create({
    data: { name: `FP Test ${stamp}`, url: "http://localhost:3000/", environment: "DEVELOPMENT", opdId: opd.id },
  });
  console.log("APP", app.id);

  const j1 = await createJob(app.id, `SCAN-TEST-FP1-${stamp}`);
  const r1 = await runAndWait(j1.id, "scan1");
  if (r1.status !== "DONE") throw new Error("scan1 failed: " + (r1.error || "?"));

  const vulns = await prisma.vulnerability.findMany({
    where: { scanJobId: j1.id },
    select: { id: true, fingerprint: true, severity: true, title: true },
  });
  console.log("VULNS1", vulns.length);
  const target = vulns.find((v) => v.fingerprint);
  if (!target) throw new Error("no fingerprinted finding to test");
  console.log("TARGET", JSON.stringify({ fp: target.fingerprint, sev: target.severity, title: target.title }));

  await prisma.findingRule.create({
    data: {
      applicationId: app.id,
      fingerprint: target.fingerprint.toLowerCase(),
      title: target.title,
      action: "SUPPRESS",
      note: "uji otomatis",
    },
  });
  await prisma.vulnerability.update({ where: { id: target.id }, data: { status: "CLOSED" } });

  const j2 = await createJob(app.id, `SCAN-TEST-FP2-${stamp}`);
  const r2 = await runAndWait(j2.id, "scan2");
  const log2 = r2.log || "";
  console.log("LOG2_HAS_FP_SKIP", log2.includes("false-positive"));
  const recreated = await prisma.vulnerability.findFirst({
    where: { scanJobId: j2.id, fingerprint: target.fingerprint.toLowerCase() },
    select: { id: true },
  });
  console.log("RECREATED", Boolean(recreated));
  console.log("LOG2_TAIL\n" + log2.split("\n").filter((l) => l.includes("false-positive") || l.includes("Selesai:")).join("\n"));

  await prisma.findingRule.deleteMany({ where: { applicationId: app.id } });
  await prisma.vulnerability.deleteMany({ where: { applicationId: app.id } });
  await prisma.scanJob.deleteMany({ where: { applicationId: app.id } });
  await prisma.application.delete({ where: { id: app.id } });
  console.log("CLEANED");
  await prisma.$disconnect();
})().catch(async (e) => {
  console.error("FAIL", e);
  try { await prisma.$disconnect(); } catch {}
  process.exit(1);
});