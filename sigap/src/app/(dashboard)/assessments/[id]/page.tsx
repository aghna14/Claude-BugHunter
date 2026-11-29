import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Download,
  FileText,
  Gauge,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Target,
  Timer,
  UserRound,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { isStaff, requireUser } from "@/lib/auth";
import { ASSESSMENT_STATUS_META, ASSESSMENT_TYPE_META, SEVERITY_META } from "@/lib/constants";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { AssessmentStatusBadge, SeverityBadge, VulnStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { updateAssessment } from "@/app/actions/assessments";

export default async function AssessmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const staff = isStaff(user.role);

  const assessment = await prisma.assessment.findUnique({
    where: { id },
    include: {
      application: { include: { opd: true } },
      assessor: true,
      vulnerabilities: { include: { assignee: true, application: true } },
    },
  });

  if (!assessment) notFound();
  if (user.role === "OPD" && assessment.application.opdId !== user.opdId) notFound();

  const rank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };
  const findings = [...assessment.vulnerabilities].sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
  const score = assessment.riskScore ?? 0;
  const scoreColor = score < 30 ? "#10b981" : score < 60 ? "#f59e0b" : "#f43f5e";
  const scoreLabel = score < 30 ? "Rendah" : score < 60 ? "Sedang" : "Tinggi";
  const duration =
    assessment.startedAt && assessment.completedAt
      ? Math.max(1, Math.round((assessment.completedAt.getTime() - assessment.startedAt.getTime()) / 86400000))
      : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
        <Link href="/assessments" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Asesmen
        </Link>
        <span className="text-muted/40">/</span>
        <span className="font-mono text-fg">{assessment.code}</span>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <AssessmentStatusBadge value={assessment.status} />
            <span className="chip">{ASSESSMENT_TYPE_META[assessment.type]?.label}</span>
            <span className="chip"><UserRound className="h-3 w-3" /> {assessment.assessor?.name ?? "Belum ditugaskan"}</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{assessment.title}</h1>
          <p className="mt-1.5 text-sm text-muted">
            <Link href={`/applications/${assessment.applicationId}`} className="font-medium text-accent hover:underline">
              {assessment.application.name}
            </Link>{" "}
            · {assessment.application.opd.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/reports/application/${assessment.applicationId}`} target="_blank" className="btn-outline">
            <Download className="h-4 w-4" /> Laporan Aplikasi
          </a>
          <Link href={`/applications/${assessment.applicationId}`} className="btn-outline">
            Detail aplikasi <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ClipboardList className="h-4 w-4 text-accent" /> Ringkasan Eksekutif
            </h2>
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {assessment.summary || "Ringkasan hasil asesmen belum diisi oleh asesor."}
            </p>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Target className="h-4 w-4 text-accent" /> Ruang Lingkup
              </h2>
              <p className="text-xs leading-relaxed text-muted">{assessment.scope || "—"}</p>
            </section>
            <section className="card p-5">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="h-4 w-4 text-accent" /> Metodologi
              </h2>
              <p className="text-xs leading-relaxed text-muted">{assessment.methodology || "—"}</p>
            </section>
          </div>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold">Temuan Asesmen</h2>
                <p className="text-xs text-muted">{findings.length} temuan tercatat pada asesmen ini.</p>
              </div>
              <div className="flex items-center gap-2">
                {(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const).map((s) => {
                  const c = findings.filter((f) => f.severity === s).length;
                  return c > 0 ? (
                    <span key={s} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-[10px] font-semibold">
                      <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY_META[s].dot)} /> {c} {SEVERITY_META[s].label}
                    </span>
                  ) : null;
                })}
              </div>
            </div>
            {findings.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="Belum ada temuan" description="Temuan dari asesmen ini akan muncul di sini." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Temuan</th>
                      <th className="hidden md:table-cell">Penanggung jawab</th>
                      <th>Status</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {findings.map((v) => (
                      <tr key={v.id}>
                        <td><SeverityBadge value={v.severity} /></td>
                        <td className="max-w-[320px]">
                          <Link href={`/vulnerabilities/${v.id}`} className="group block">
                            <span className="block truncate text-[13px] font-medium group-hover:text-accent">{v.title}</span>
                            <span className="block font-mono text-[10px] text-muted">{v.code} · {v.surface}</span>
                          </Link>
                        </td>
                        <td className="hidden text-xs text-muted md:table-cell">{v.assignee?.name ?? "—"}</td>
                        <td><VulnStatusBadge value={v.status} /></td>
                        <td className="text-right">
                          <Link href={`/vulnerabilities/${v.id}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-accent">
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Timer className="h-4 w-4 text-accent" /> Linimasa Asesmen
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { label: "Dimulai", value: assessment.startedAt ? formatDate(assessment.startedAt) : "—" },
                { label: "Selesai", value: assessment.completedAt ? formatDate(assessment.completedAt) : "Berlangsung" },
                { label: "Durasi", value: duration ? `${duration} hari` : "—" },
              ].map((d) => (
                <div key={d.label} className="rounded-xl border border-line bg-surface-2/40 p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted">{d.label}</p>
                  <p className="mt-1 text-sm font-semibold">{d.value}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Skor Risiko</h2>
              <Gauge className="h-4 w-4 text-muted" />
            </div>
            <div className="flex flex-col items-center py-2">
              <div
                className="relative grid h-28 w-28 place-items-center rounded-full"
                style={{ background: `conic-gradient(${scoreColor} ${score}%, var(--line) 0)` }}
              >
                <div className="grid h-24 w-24 place-items-center rounded-full bg-card">
                  <div className="text-center">
                    <p className="text-3xl font-bold leading-none">{assessment.riskScore ?? "—"}</p>
                    <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">dari 100</p>
                  </div>
                </div>
              </div>
              <span
                className="mt-3 rounded-full px-2.5 py-1 text-[10px] font-semibold"
                style={{ background: `${scoreColor}18`, color: scoreColor }}
              >
                Risiko {scoreLabel}
              </span>
            </div>
            <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-xs">
              {[
                { label: "Kode asesmen", value: <span className="font-mono">{assessment.code}</span> },
                { label: "Aplikasi", value: <Link href={`/applications/${assessment.applicationId}`} className="text-accent hover:underline">{assessment.application.name}</Link> },
                { label: "OPD", value: assessment.application.opd.name },
                { label: "Jenis", value: ASSESSMENT_TYPE_META[assessment.type]?.label },
                { label: "Asesor", value: assessment.assessor?.name ?? "—" },
                { label: "Jumlah temuan", value: `${findings.length} temuan` },
                { label: "Diperbarui", value: formatDate(assessment.updatedAt, "d MMM yyyy") },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="text-right font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {staff && (
            <section className="card p-5">
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <ShieldAlert className="h-4 w-4 text-accent" /> Perbarui Asesmen
              </h2>
              <p className="mb-4 text-[11px] text-muted">Catat hasil akhir dan skor risiko asesmen.</p>
              <form action={updateAssessment} className="space-y-3">
                <input type="hidden" name="id" value={assessment.id} />
                <div>
                  <label className="label">Status</label>
                  <select name="status" defaultValue={assessment.status} className="input">
                    {Object.entries(ASSESSMENT_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Skor risiko (0–100)</label>
                  <input name="riskScore" type="number" min="0" max="100" defaultValue={assessment.riskScore ?? ""} className="input" placeholder="45" />
                </div>
                <div>
                  <label className="label">Ringkasan hasil</label>
                  <textarea name="summary" rows={4} defaultValue={assessment.summary ?? ""} className="input resize-none" placeholder="Tuliskan kesimpulan asesmen…" />
                </div>
                <button type="submit" className="btn-primary w-full">
                  <ShieldCheck className="h-4 w-4" /> Simpan Perubahan
                </button>
              </form>
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <FileText className="h-4 w-4 text-accent" /> Dokumen
            </h2>
            <a href={`/api/reports/application/${assessment.applicationId}`} target="_blank" className="flex items-center justify-between rounded-lg border border-line bg-surface-2/40 px-3 py-2.5 text-xs text-muted transition-colors hover:border-accent/30 hover:text-fg">
              Laporan keamanan aplikasi <Download className="h-3.5 w-3.5" />
            </a>
            <p className="mt-3 text-[10px] text-muted/70">Terakhir diperbarui {formatDateTime(assessment.updatedAt)}</p>
          </section>
        </div>
      </div>
    </div>
  );
}