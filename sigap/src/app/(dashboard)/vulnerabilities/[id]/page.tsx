import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Download,
  ExternalLink,
  FileCode2,
  Fingerprint,
  Gauge,
  Layers,
  Link2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  Wrench,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { isStaff, requireUser } from "@/lib/auth";
import { OPEN_VULN_STATUSES, SEVERITY_META, SLA_DAYS, VULN_STATUS_META } from "@/lib/constants";
import { cn, daysUntil, formatDate, formatDateTime } from "@/lib/utils";
import { SeverityBadge, VulnSourceBadge, VulnStatusBadge } from "@/components/badges";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Modal } from "@/components/modal";
import { updateVulnerabilityStatus, deleteVulnerability, setFindingDisposition } from "@/app/actions/vulnerabilities";

export default async function VulnerabilityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const vuln = await prisma.vulnerability.findUnique({
    where: { id },
    include: {
      application: { include: { opd: true } },
      assessment: true,
      assignee: true,
      externalScan: { select: { id: true, code: true, tool: true } },
    },
  });

  if (!vuln) notFound();
  if (user.role === "OPD" && vuln.application.opdId !== user.opdId) notFound();

  const staff = isStaff(user.role);
  const isOpen = (OPEN_VULN_STATUSES as readonly string[]).includes(vuln.status);
  const daysLeft = daysUntil(vuln.dueDate);
  const sev = SEVERITY_META[vuln.severity];
  const totalDays = vuln.dueDate ? Math.max(1, Math.round((vuln.dueDate.getTime() - vuln.publishedAt.getTime()) / 86400000)) : SLA_DAYS[vuln.severity] ?? 30;
  const elapsed = Math.max(0, Math.round((Date.now() - vuln.publishedAt.getTime()) / 86400000));
  const progress = Math.min(100, Math.round((elapsed / totalDays) * 100));
  const tags = (vuln.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean);

  const dispositionFingerprint = (vuln.fingerprint ?? `manual:${vuln.id}`).toLowerCase();
  const findingRule = await prisma.findingRule.findUnique({
    where: {
      applicationId_fingerprint: { applicationId: vuln.applicationId, fingerprint: dispositionFingerprint },
    },
  });

  const stepIndex =
    vuln.status === "NEW" ? 0 : vuln.status === "TRIAGE" ? 1 : vuln.status === "IN_PROGRESS" ? 1 : vuln.status === "REMEDIATED" ? 2 : vuln.status === "VERIFIED" || vuln.status === "CLOSED" ? 3 : 1;
  const steps = [
    { label: "Ditemukan", desc: formatDate(vuln.publishedAt) },
    { label: "Triase", desc: "Prioritas & penugasan" },
    { label: "Diperbaiki", desc: vuln.remediatedAt ? formatDate(vuln.remediatedAt) : "Menunggu perbaikan" },
    { label: "Terverifikasi", desc: vuln.verifiedAt ? formatDate(vuln.verifiedAt) : "Menunggu verifikasi" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
        <Link href="/vulnerabilities" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Kerentanan
        </Link>
        <ChevronRight className="h-3 w-3 text-muted/40" />
        <span className="font-mono text-fg">{vuln.code}</span>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <SeverityBadge value={vuln.severity} />
            <VulnStatusBadge value={vuln.status} />
            <span className="chip">{vuln.category.replace(/^A\d+:\d+\s*/, "")}</span>
            {vuln.source !== "MANUAL" && (
              <VulnSourceBadge value={vuln.source} tool={vuln.externalScan?.tool ?? null} />
            )}
            {isOpen && daysLeft < 0 && (
              <span className="badge bg-rose-500/10 text-rose-500 ring-rose-500/20">
                <AlertTriangle className="h-3 w-3" /> Melewati SLA {Math.abs(daysLeft)} hari
              </span>
            )}
          </div>
          <h1 className="text-balance text-xl font-bold leading-snug tracking-tight sm:text-2xl">{vuln.title}</h1>
          <p className="mt-1.5 text-sm text-muted">
            Ditemukan pada{" "}
            <Link href={`/applications/${vuln.applicationId}`} className="font-medium text-accent hover:underline">
              {vuln.application.name}
            </Link>{" "}
            · {vuln.application.opd.name}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a href={`/api/reports/vulnerability/${vuln.id}`} target="_blank" className="btn-outline">
            <Download className="h-4 w-4" /> Unduh Laporan
          </a>
          {user.role === "SUPER_ADMIN" || user.role === "ADMIN" ? (
            <Modal
              title="Hapus temuan ini?"
              description="Tindakan ini tidak dapat dibatalkan."
              trigger={
                <button className="btn-danger">
                  <Trash2 className="h-4 w-4" /> Hapus
                </button>
              }
            >
              <form action={deleteVulnerability} className="space-y-4">
                <input type="hidden" name="id" value={vuln.id} />
                <p className="text-sm text-muted">
                  Temuan <span className="font-semibold text-fg">{vuln.code}</span> — {vuln.title} akan dihapus permanen
                  beserta riwayatnya.
                </p>
                <div className="flex justify-end">
                  <ConfirmSubmit message="Yakin ingin menghapus temuan ini secara permanen?" className="btn-danger">
                    <Trash2 className="h-4 w-4" /> Hapus permanen
                  </ConfirmSubmit>
                </div>
              </form>
            </Modal>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <FileCode2 className="h-4 w-4 text-accent" /> Deskripsi Temuan
            </h2>
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {vuln.description || "Belum ada deskripsi teknis untuk temuan ini."}
            </p>
          </section>

          <section className="card overflow-hidden border-l-2 border-l-rose-500/60 p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="h-4 w-4 text-rose-500" /> Dampak
            </h2>
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {vuln.impact || "Dampak belum dianalisis."}
            </p>
          </section>

          {vuln.evidence && (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Fingerprint className="h-4 w-4 text-accent" /> Bukti Teknis
                </h2>
                <span className="text-[10px] uppercase tracking-wider text-muted">Evidence</span>
              </div>
              <pre className="overflow-x-auto bg-[#070911] p-4 font-mono text-[11px] leading-relaxed text-slate-300">
                <code>{vuln.evidence}</code>
              </pre>
            </section>
          )}

          <section className="card overflow-hidden border-l-2 border-l-emerald-500/60 p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Wrench className="h-4 w-4 text-emerald-500" /> Rekomendasi Perbaikan
            </h2>
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {vuln.remediation || "Rekomendasi perbaikan belum tersedia."}
            </p>
            {vuln.reference && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                {vuln.reference.split(",").map((ref) => (
                  <a key={ref} href={ref.trim()} target="_blank" rel="noreferrer" className="chip hover:text-accent">
                    <Link2 className="h-3 w-3" /> {ref.trim().replace(/^https?:\/\//, "")}
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <CircleDashed className="h-4 w-4 text-accent" /> Progres Penanganan
            </h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {steps.map((step, i) => {
                const done = i <= stepIndex;
                const current = i === stepIndex;
                return (
                  <div
                    key={step.label}
                    className={cn(
                      "relative rounded-xl border p-3.5",
                      current ? "border-accent/40 bg-accent/5" : "border-line bg-surface-2/30",
                    )}
                  >
                    <span
                      className={cn(
                        "mb-2 grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold",
                        done ? "bg-emerald-500/15 text-emerald-500" : "bg-surface-2 text-muted",
                      )}
                    >
                      {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                    </span>
                    <p className={cn("text-xs font-semibold", current ? "text-fg" : "text-fg/70")}>{step.label}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{step.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Ringkasan</h2>
              <Gauge className="h-4 w-4 text-muted" />
            </div>
            <div className="mb-4 flex items-center gap-4 rounded-xl border border-line bg-surface-2/40 p-3.5">
              <div
                className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full"
                style={{
                  background: `conic-gradient(${sev.color} ${Math.min(100, ((vuln.cvss ?? 0) / 10) * 100)}%, var(--line) 0)`,
                }}
              >
                <div className="grid h-[52px] w-[52px] place-items-center rounded-full bg-card">
                  <span className="text-lg font-bold leading-none">{vuln.cvss?.toFixed(1) ?? "—"}</span>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">CVSS Score</p>
                <p className="mt-0.5 text-xs text-muted">
                  {vuln.cvss ? (vuln.cvss >= 9 ? "Kritis" : vuln.cvss >= 7 ? "Tinggi" : vuln.cvss >= 4 ? "Sedang" : "Rendah") : "Belum dinilai"}
                </p>
                <p className="mt-1 text-[10px] text-muted/70">Skala 0.0 – 10.0</p>
              </div>
            </div>

            <dl className="space-y-3 text-xs">
              {[
                { label: "Kode temuan", value: <span className="font-mono">{vuln.code}</span> },
                { label: "Aplikasi", value: <Link href={`/applications/${vuln.applicationId}`} className="text-accent hover:underline">{vuln.application.name}</Link> },
                { label: "Perangkat daerah", value: vuln.application.opd.name },
                { label: "Endpoint / surface", value: <span className="break-all font-mono text-[10px]">{vuln.surface ?? "—"}</span> },
                { label: "Kategori", value: vuln.category },
                {
                  label: "Sumber temuan",
                  value: (
                    <VulnSourceBadge value={vuln.source} tool={vuln.externalScan?.tool ?? null} />
                  ),
                },
                ...(vuln.externalScan
                  ? [
                      {
                        label: "Laporan eksternal",
                        value: (
                          <Link
                            href={`/applications/${vuln.applicationId}?tab=pemindaian`}
                            className="text-accent hover:underline"
                          >
                            {vuln.externalScan.code}
                          </Link>
                        ),
                      },
                    ]
                  : []),
                { label: "CWE", value: vuln.cwe ?? "—" },
                { label: "Dipublikasikan", value: formatDate(vuln.publishedAt, "d MMM yyyy") },
                { label: "Tenggat SLA", value: formatDate(vuln.dueDate, "d MMM yyyy") },
                {
                  label: "Penanggung jawab",
                  value: vuln.assignee ? (
                    <span className="inline-flex items-center gap-1.5"><UserRound className="h-3 w-3 text-muted" />{vuln.assignee.name}</span>
                  ) : (
                    "Belum ditugaskan"
                  ),
                },
                ...(vuln.assessment
                  ? [{ label: "Asesmen", value: <Link href={`/assessments/${vuln.assessment.id}`} className="text-accent hover:underline">{vuln.assessment.code}</Link> }]
                  : []),
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
                  <dt className="shrink-0 text-muted">{row.label}</dt>
                  <dd className="text-right font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>

            {tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
                {tags.map((t) => (
                  <span key={t} className="chip text-[10px]">{t}</span>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-1 text-sm font-semibold">SLA Perbaikan</h2>
            <p className="text-[11px] text-muted">
              Target penyelesaian {totalDays} hari berdasarkan severity {sev.label.toLowerCase()}.
            </p>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="text-muted">{elapsed} hari berjalan</span>
                <span className={cn("font-semibold", isOpen && daysLeft < 0 ? "text-rose-500" : "text-fg")}>
                  {vuln.status === "VERIFIED" || vuln.status === "CLOSED"
                    ? "Selesai"
                    : daysLeft < 0
                      ? `Lewat ${Math.abs(daysLeft)} hari`
                      : `Sisa ${daysLeft} hari`}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className={cn("h-full rounded-full", isOpen && daysLeft < 0 ? "bg-rose-500" : progress > 75 ? "bg-amber-500" : "bg-emerald-500")}
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
                <CalendarClock className="h-3 w-3" />
                {vuln.remediatedAt
                  ? `Diperbaiki ${formatDate(vuln.remediatedAt)}`
                  : `Tenggat ${formatDate(vuln.dueDate)}`}
              </div>
            </div>
          </section>

          {staff && (
            <section className="card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <ShieldAlert className="h-4 w-4 text-accent" /> Ubah Status
              </h2>
              <form action={updateVulnerabilityStatus} className="space-y-3">
                <input type="hidden" name="id" value={vuln.id} />
                <input type="hidden" name="redirectTo" value={`/vulnerabilities/${vuln.id}`} />
                <select name="status" defaultValue={vuln.status} className="input">
                  {Object.entries(VULN_STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-primary w-full">
                  <ShieldCheck className="h-4 w-4" /> Perbarui Status
                </button>
              </form>
              <p className="mt-2.5 text-[10px] leading-relaxed text-muted">
                Perubahan status tercatat pada log audit dan terlihat oleh OPD terkait.
              </p>
            </section>
          )}

          {staff && (
            <section className="card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Fingerprint className="h-4 w-4 text-accent" /> Disposisi & Tuning Temuan
              </h2>
              {findingRule ? (
                <p className="mb-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-[11px] text-muted">
                  Aturan aktif: <span className="font-semibold text-fg">{findingRule.action}</span>
                  {findingRule.severityOverride ? ` → ${findingRule.severityOverride}` : ""}
                  {findingRule.createdByName ? ` · oleh ${findingRule.createdByName}` : ""}
                </p>
              ) : (
                <p className="mb-3 text-[11px] text-muted">
                  Belum ada aturan. Tanpa aturan, temuan ini akan dibuat ulang bila masih terdeteksi pada scan berikutnya.
                </p>
              )}
              <form action={setFindingDisposition} className="space-y-3">
                <input type="hidden" name="id" value={vuln.id} />
                <select name="action" defaultValue={findingRule?.action ?? "SUPPRESS"} className="input">
                  <option value="SUPPRESS">Tandai false positive (jangan buat ulang)</option>
                  <option value="ACCEPT">Terima risiko (jangan buat ulang)</option>
                  <option value="SEVERITY">Override severity</option>
                  <option value="CLEAR">Hapus aturan</option>
                </select>
                <select name="severity" defaultValue={findingRule?.severityOverride ?? ""} className="input">
                  <option value="">— severity (hanya untuk override) —</option>
                  {Object.entries(SEVERITY_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                <textarea
                  name="note"
                  rows={2}
                  maxLength={1000}
                  placeholder="Alasan / catatan (opsional)"
                  className="input"
                  defaultValue={findingRule?.note ?? ""}
                />
                <button type="submit" className="btn-outline w-full">
                  <Fingerprint className="h-4 w-4" /> Simpan disposisi
                </button>
              </form>
              <p className="mt-2.5 text-[10px] leading-relaxed text-muted">
                False-positive / risiko diterima akan dilewati otomatis pada pemindaian berikutnya. Override severity juga menyetel
                ulang tenggat SLA.{vuln.fingerprint ? "" : " (Temuan manual tidak memiliki fingerprint scanner.)"}
              </p>
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <BookOpen className="h-4 w-4 text-accent" /> Referensi Standar
            </h2>
            <div className="space-y-2">
              <a href="https://owasp.org/Top10/" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-xs text-muted transition-colors hover:border-accent/30 hover:text-fg">
                OWASP Top 10 <ExternalLink className="h-3 w-3" />
              </a>
              <a href="https://cwe.mitre.org/" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-xs text-muted transition-colors hover:border-accent/30 hover:text-fg">
                MITRE CWE Database <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-3 text-[10px] text-muted/70">Terakhir diperbarui {formatDateTime(vuln.updatedAt)}</p>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Link href="/vulnerabilities" className="btn-ghost">
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>
        <Link href={`/applications/${vuln.applicationId}`} className="btn-outline">
          Detail aplikasi <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}