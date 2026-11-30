import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Boxes,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Link2,
  Lock,
  Mail,
  Paperclip,
  Pencil,
  Phone,
  Radar,
  RefreshCw,
  Save,
  ScanSearch,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canManage, isStaff, requireUser } from "@/lib/auth";
import {
  APP_ENV_META,
  APP_STATUS_META,
  APP_TYPE_META,
  ASSESSMENT_STATUS_META,
  ASSESSMENT_TYPE_META,
  DATA_CLASS_META,
  EXTERNAL_SCAN_TOOL_META,
  OPEN_VULN_STATUSES,
  SCAN_PROFILE_META,
  SEVERITIES,
  SEVERITY_META,
} from "@/lib/constants";
import { cn, daysUntil, formatDate, formatDateTime, percent } from "@/lib/utils";
import { AppStatusBadge, AssessmentStatusBadge, ScanStatusBadge, SeverityBadge, VulnSourceBadge, VulnStatusBadge } from "@/components/badges";
import { ScanForm } from "@/components/scan-form";
import { ExternalScanForm } from "@/components/external-scan-form";
import { ExternalScanEditForm } from "@/components/external-scan-edit-form";
import { Modal } from "@/components/modal";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { reviewApplication, submitApplication, deleteApplication } from "@/app/actions/applications";
import { issueCertificate } from "@/app/actions/certificates";
import { startVerificationScan, updateScanSchedule } from "@/app/actions/scans";
import { deleteExternalScan } from "@/app/actions/external-scans";

export default async function ApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "ringkasan";
  const user = await requireUser();

  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      opd: true,
      reviewer: true,
      createdBy: true,
      certificate: true,
      assessments: {
        include: { assessor: true, _count: { select: { vulnerabilities: true } } },
        orderBy: { createdAt: "desc" },
      },
      vulnerabilities: {
        include: { assignee: true, assessment: true, externalScan: { select: { tool: true } } },
        orderBy: { publishedAt: "desc" },
      },
      scanJobs: {
        include: { triggeredBy: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      externalScans: {
        select: {
          id: true,
          code: true,
          title: true,
          tool: true,
          scanDate: true,
          findingsCount: true,
          criticalCount: true,
          highCount: true,
          mediumCount: true,
          lowCount: true,
          infoCount: true,
          riskScore: true,
          notes: true,
          fileName: true,
          createdAt: true,
          uploadedBy: { select: { name: true } },
          _count: { select: { vulnerabilities: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!app) notFound();
  if (user.role === "OPD" && app.opdId !== user.opdId) notFound();

  const staff = isStaff(user.role);
  const openVulns = app.vulnerabilities.filter((v) => (OPEN_VULN_STATUSES as readonly string[]).includes(v.status));
  const fixedVulns = app.vulnerabilities.filter((v) => ["REMEDIATED", "VERIFIED", "CLOSED"].includes(v.status));
  const certDays = app.certificate ? daysUntil(app.certificate.expiresAt) : 0;
  const canReview = staff && (app.status === "SUBMITTED" || app.status === "REVIEW");
  const canIssue = staff && (app.status === "APPROVED" || app.status === "SUSPENDED");
  const canSubmit = app.status === "DRAFT" || app.status === "REVISION";
  const isAdmin = canManage(user.role);

  const tabs = [
    { key: "ringkasan", label: "Ringkasan", icon: Layers },
    { key: "temuan", label: "Temuan", icon: ShieldAlert, count: app.vulnerabilities.length },
    { key: "pemindaian", label: "Pemindaian", icon: Radar, count: app.scanJobs.length + app.externalScans.length },
    { key: "asesmen", label: "Asesmen", icon: ScanSearch, count: app.assessments.length },
    { key: "sertifikat", label: "Sertifikat", icon: Award, count: app.certificate ? 1 : 0 },
  ];

  const sevCount = (s: string) => openVulns.filter((v) => v.severity === s).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
        <Link href="/applications" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Aplikasi OPD
        </Link>
        <span className="text-muted/40">/</span>
        <span className="text-fg">{app.name}</span>
      </div>

      {/* Header */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl" style={{ background: `${app.opd.color}22` }} />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <div
              className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-lg font-bold text-white shadow-lg"
              style={{ background: `linear-gradient(135deg, ${app.opd.color}, ${app.opd.color}aa)` }}
            >
              {app.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{app.name}</h1>
                <AppStatusBadge value={app.status} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {app.opd.name}</span>
                <span className="text-muted/40">·</span>
                <span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" /> {APP_TYPE_META[app.type]?.label}</span>
                <span className="text-muted/40">·</span>
                <span>{APP_ENV_META[app.environment]?.label}</span>
                {app.url && (
                  <>
                    <span className="text-muted/40">·</span>
                    <a href={app.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                      {app.url.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className={cn("badge", DATA_CLASS_META[app.dataClass ?? "PUBLIK"]?.className)}>
                  <Database className="h-3 w-3" /> Data {DATA_CLASS_META[app.dataClass ?? "PUBLIK"]?.label}
                </span>
                {app.techStack && <span className="chip">{app.techStack}</span>}
                {app.certificate?.status === "ACTIVE" && (
                  <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
                    <Award className="h-3 w-3" /> Tersertifikasi · berlaku {certDays} hari
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a href={`/api/reports/application/${app.id}`} target="_blank" className="btn-outline">
              <FileText className="h-4 w-4" /> Laporan PDF
            </a>
            {staff && (
              <ScanForm
                fixedApp={{ id: app.id, name: app.name, opdName: app.opd.name, url: app.url }}
                back={`/applications/${app.id}`}
                title="Pemindaian keamanan"
                trigger={
                  <button className="btn-outline">
                    <Radar className="h-4 w-4" /> Pemindai
                  </button>
                }
              />
            )}
            {canReview && (
              <Modal
                title="Review pengajuan aplikasi"
                description="Tentukan keputusan berdasarkan kelengkapan dan hasil asesmen."
                width="max-w-xl"
                trigger={
                  <button className="btn-primary">
                    <ClipboardCheck className="h-4 w-4" /> Review Pengajuan
                  </button>
                }
              >
                <form action={reviewApplication} className="space-y-4">
                  <input type="hidden" name="id" value={app.id} />
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Temuan", value: app.vulnerabilities.length },
                      { label: "Kritis", value: sevCount("CRITICAL") },
                      { label: "Asesmen", value: app.assessments.length },
                    ].map((s) => (
                      <div key={s.label} className="rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-center">
                        <p className="text-lg font-bold">{s.value}</p>
                        <p className="text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="label">Catatan review</label>
                    <textarea name="note" rows={4} className="input resize-none" placeholder="Tuliskan hasil review, temuan utama, atau alasan keputusan…" />
                    <p className="mt-1 text-[10px] text-muted">Catatan wajib diisi untuk keputusan “Minta Perbaikan” dan “Tolak”.</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                    <button type="submit" name="action" value="revision" className="btn-outline">
                      <RefreshCw className="h-4 w-4" /> Minta Perbaikan
                    </button>
                    <button type="submit" name="action" value="reject" className="btn-danger">
                      <XCircle className="h-4 w-4" /> Tolak
                    </button>
                    <button type="submit" name="action" value="approve" className="btn-primary">
                      <CheckCircle2 className="h-4 w-4" /> Setujui
                    </button>
                  </div>
                </form>
              </Modal>
            )}
            {canIssue && (
              <Modal
                title="Terbitkan sertifikat keamanan"
                description="Sertifikat berlaku 12 bulan dan dapat diverifikasi publik."
                trigger={
                  <button className="btn-primary">
                    <Award className="h-4 w-4" /> Terbitkan Sertifikat
                  </button>
                }
              >
                <form action={issueCertificate} className="space-y-4">
                  <input type="hidden" name="applicationId" value={app.id} />
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-4 w-4" /> Aplikasi siap disertifikasi
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Pastikan seluruh temuan kritis dan tinggi telah diperbaiki. Sertifikat akan menampilkan kode unik, QR
                      verifikasi, dan watermark yang dapat dipasang di website OPD.
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-muted">
                    <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Masa berlaku 12 bulan</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Halaman verifikasi publik</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Watermark PNG &amp; SVG</li>
                  </ul>
                  <div className="flex justify-end border-t border-line pt-4">
                    <button type="submit" className="btn-primary">
                      <Award className="h-4 w-4" /> Terbitkan Sekarang
                    </button>
                  </div>
                </form>
              </Modal>
            )}
            {canSubmit && (
              <form action={submitApplication}>
                <input type="hidden" name="id" value={app.id} />
                <button className="btn-primary">
                  <Send className="h-4 w-4" /> {app.status === "DRAFT" ? "Kirim Pengajuan" : "Ajukan Ulang"}
                </button>
              </form>
            )}
            {app.certificate && (
              <Link href={`/certificates/${app.certificate.id}`} className="btn-outline">
                <Award className="h-4 w-4" /> Lihat Sertifikat
              </Link>
            )}
            {isAdmin && (
              <Modal
                title="Hapus aplikasi?"
                description="Seluruh data asesmen, temuan, dan sertifikat terkait akan dihapus."
                trigger={
                  <button className="btn-ghost text-rose-500 dark:text-rose-400" title="Hapus aplikasi">
                    <Trash2 className="h-4 w-4" />
                  </button>
                }
              >
                <form action={deleteApplication} className="space-y-4">
                  <input type="hidden" name="id" value={app.id} />
                  <p className="text-sm text-muted">
                    Aplikasi <span className="font-semibold text-fg">{app.name}</span> beserta {app.vulnerabilities.length} temuan
                    dan {app.assessments.length} asesmen akan dihapus permanen.
                  </p>
                  <div className="flex justify-end">
                    <ConfirmSubmit message="Yakin ingin menghapus aplikasi ini?" className="btn-danger">
                      <Trash2 className="h-4 w-4" /> Hapus permanen
                    </ConfirmSubmit>
                  </div>
                </form>
              </Modal>
            )}
          </div>
        </div>

        {/* Risk strip */}
        <div className="relative mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted">Temuan terbuka</p>
            <p className="mt-1 text-xl font-bold">{openVulns.length}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted">Sudah diperbaiki</p>
            <p className="mt-1 text-xl font-bold text-emerald-500">{fixedVulns.length}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted">Skor risiko asesmen terakhir</p>
            <p className="mt-1 text-xl font-bold">{app.assessments[0]?.riskScore ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted">Kepatuhan temuan</p>
            <p className="mt-1 text-xl font-bold">
              {percent(fixedVulns.length, app.vulnerabilities.length)}%
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-card p-1">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Link
              key={t.key}
              href={`/applications/${app.id}${t.key === "ringkasan" ? "" : `?tab=${t.key}`}`}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
              {typeof t.count === "number" && t.count > 0 && (
                <span className="rounded-full bg-surface-2 px-1.5 text-[9px] font-bold text-muted">{t.count}</span>
              )}
            </Link>
          );
        })}
      </div>

      {tab === "ringkasan" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            <section className="card p-5">
              <h2 className="mb-3 text-sm font-semibold">Tentang Aplikasi</h2>
              <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
                {app.description || "Belum ada deskripsi aplikasi."}
              </p>
              <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                {[
                  { label: "Jenis aplikasi", value: APP_TYPE_META[app.type]?.label },
                  { label: "Lingkungan", value: APP_ENV_META[app.environment]?.label },
                  { label: "Klasifikasi data", value: DATA_CLASS_META[app.dataClass ?? "PUBLIK"]?.label },
                  { label: "Teknologi", value: app.techStack || "—" },
                  { label: "URL aplikasi", value: app.url ? app.url.replace(/^https?:\/\//, "") : "—" },
                  { label: "Repositori", value: app.repoUrl ? app.repoUrl.replace(/^https?:\/\//, "") : "Tidak dibagikan" },
                  { label: "Ditambahkan", value: formatDate(app.createdAt) },
                  { label: "Pengaju", value: app.createdBy?.name ?? "—" },
                ].map((row) => (
                  <div key={row.label}>
                    <p className="text-[10px] uppercase tracking-wider text-muted">{row.label}</p>
                    <p className="mt-0.5 break-all text-xs font-medium text-fg">{row.value}</p>
                  </div>
                ))}
              </div>
            </section>

            {app.submissionNote && (
              <section className="card p-5">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <FileText className="h-4 w-4 text-amber-500" /> Catatan Pengajuan
                </h2>
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">{app.submissionNote}</p>
              </section>
            )}

            {app.reviewNote && (
              <section className={cn("card border-l-2 p-5", app.status === "REJECTED" || app.status === "REVISION" ? "border-l-rose-500/60" : "border-l-emerald-500/60")}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <ClipboardCheck className={cn("h-4 w-4", app.status === "REJECTED" || app.status === "REVISION" ? "text-rose-500" : "text-emerald-500")} /> Catatan Review Diskominfo
                </h2>
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">{app.reviewNote}</p>
                <p className="mt-2 text-[10px] text-muted/70">
                  {app.reviewer ? `oleh ${app.reviewer.name}` : ""} {app.reviewedAt ? `· ${formatDateTime(app.reviewedAt)}` : ""}
                </p>
              </section>
            )}

            <section className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Temuan Terbaru</h2>
                <Link href={`/applications/${app.id}?tab=temuan`} className="text-[11px] font-medium text-accent hover:underline">Lihat semua</Link>
              </div>
              {app.vulnerabilities.length > 0 ? (
                <div className="space-y-2">
                  {app.vulnerabilities.slice(0, 4).map((v) => (
                    <Link key={v.id} href={`/vulnerabilities/${v.id}`} className="group flex items-center gap-3 rounded-xl border border-line bg-surface-2/30 p-3 transition-colors hover:border-accent/30">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", SEVERITY_META[v.severity].dot)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-fg group-hover:text-accent">{v.title}</span>
                        <span className="block font-mono text-[10px] text-muted">{v.code} · {v.surface}</span>
                      </span>
                      <VulnStatusBadge value={v.status} />
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState icon={ShieldCheck} title="Tidak ada temuan" description="Aplikasi ini belum memiliki temuan keamanan." className="py-8" />
              )}
            </section>
          </div>

          <div className="space-y-4 xl:col-span-4">
            <section className="card p-5">
              <h2 className="mb-4 text-sm font-semibold">Riwayat Pengajuan</h2>
              <div className="space-y-0">
                {[
                  { label: "Aplikasi ditambahkan", date: app.createdAt, done: true },
                  { label: "Pengajuan dikirim", date: app.submittedAt, done: Boolean(app.submittedAt) },
                  { label: "Review Diskominfo", date: app.reviewedAt, done: Boolean(app.reviewedAt) },
                  { label: "Sertifikat diterbitkan", date: app.certifiedAt, done: Boolean(app.certifiedAt) },
                ].map((s, i, arr) => (
                  <div key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < arr.length - 1 && <span className="absolute left-[11px] top-6 h-full w-px bg-line" />}
                    <span className={cn("z-10 mt-0.5 grid h-[23px] w-[23px] shrink-0 place-items-center rounded-full border", s.done ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500" : "border-line bg-surface-2 text-muted/50")}>
                      {s.done ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <div>
                      <p className={cn("text-xs font-medium", s.done ? "text-fg" : "text-muted")}>{s.label}</p>
                      <p className="mt-0.5 text-[10px] text-muted/70">{s.date ? formatDate(s.date, "d MMM yyyy • HH:mm") : "Belum dilakukan"}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <h2 className="mb-3 text-sm font-semibold">Penanggung Jawab</h2>
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-500">
                  <UserRound className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold">{app.picName ?? "Belum diisi"}</p>
                  <p className="text-[10px] text-muted">{app.picPhone ?? "—"}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
                <p className="flex items-center gap-2 text-muted"><Mail className="h-3.5 w-3.5" /> {app.opd.email ?? "—"}</p>
                <p className="flex items-center gap-2 text-muted"><Phone className="h-3.5 w-3.5" /> {app.opd.phone ?? "—"}</p>
              </div>
            </section>

            <section className="card p-5">
              <h2 className="mb-3 text-sm font-semibold">Perangkat Daerah</h2>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg text-white" style={{ background: app.opd.color }}>
                  <Building2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{app.opd.name}</p>
                  <p className="text-[10px] text-muted">Kode {app.opd.code}</p>
                </div>
              </div>
              <p className="mt-3 border-t border-line pt-3 text-[11px] text-muted">Kepala: {app.opd.head ?? "—"}</p>
              <Link href={`/applications?opd=${app.opd.id}`} className="mt-3 flex items-center justify-between text-[11px] font-medium text-accent hover:underline">
                Lihat semua aplikasi OPD <ArrowRight className="h-3 w-3" />
              </Link>
            </section>
          </div>
        </div>
      )}

      {tab === "temuan" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {SEVERITIES.map((s) => (
              <div key={s} className="card flex items-center gap-2.5 p-3">
                <span className={cn("h-7 w-1 rounded-full", SEVERITY_META[s].dot)} />
                <div>
                  <p className="text-base font-bold leading-none">{sevCount(s)}</p>
                  <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">{SEVERITY_META[s].label}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-xs text-muted">Seluruh temuan pada aplikasi ini</p>
              <Link href="/vulnerabilities" className="btn-outline btn-sm">
                Kelola temuan <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Temuan</th>
                    <th className="hidden md:table-cell">Surface</th>
                    <th>Status</th>
                    <th className="hidden sm:table-cell">Tenggat</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {app.vulnerabilities.map((v) => (
                    <tr key={v.id}>
                      <td><SeverityBadge value={v.severity} /></td>
                      <td className="max-w-[320px]">
                        <Link href={`/vulnerabilities/${v.id}`} className="group block">
                          <span className="block truncate text-[13px] font-medium group-hover:text-accent">{v.title}</span>
                          <span className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted">
                            {v.code}
                            {v.source !== "MANUAL" && (
                              <VulnSourceBadge value={v.source} tool={v.externalScan?.tool ?? null} className="text-[9px]" />
                            )}
                          </span>
                        </Link>
                      </td>
                      <td className="hidden max-w-[180px] md:table-cell"><span className="block truncate font-mono text-[10px] text-muted">{v.surface ?? "—"}</span></td>
                      <td><VulnStatusBadge value={v.status} /></td>
                      <td className="hidden whitespace-nowrap text-[11px] text-muted sm:table-cell">{formatDate(v.dueDate)}</td>
                      <td className="text-right">
                        <Link href={`/vulnerabilities/${v.id}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-accent">
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {app.vulnerabilities.length === 0 && (
                    <tr><td colSpan={6}><EmptyState icon={ShieldCheck} title="Tidak ada temuan" description="Belum ada kerentanan yang tercatat untuk aplikasi ini." /></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "pemindaian" && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-semibold">Pemindaian otomatis</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Cek bawaan (header, cookie, TLS, berkas sensitif, CORS, error) dan adapter Claude-BugHunter. Temuan tercatat
                otomatis ke tabel kerentanan.
              </p>
            </div>
            {staff && (
              <div className="flex flex-wrap items-center gap-2">
                <form action={startVerificationScan}>
                  <input type="hidden" name="applicationId" value={app.id} />
                  <input type="hidden" name="back" value={`/applications/${app.id}?tab=pemindaian`} />
                  <button
                    className="btn-outline btn-sm"
                    title="Jalankan ulang dan tutup otomatis temuan yang tidak lagi terdeteksi"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Verifikasi Perbaikan
                  </button>
                </form>
                <ScanForm
                  fixedApp={{ id: app.id, name: app.name, opdName: app.opd.name, url: app.url }}
                  back={`/applications/${app.id}`}
                  title="Pemindaian keamanan"
                  trigger={
                    <button className="btn-primary btn-sm">
                      <Radar className="h-3.5 w-3.5" /> Jalankan Pemindaian
                    </button>
                  }
                />
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <CalendarClock className="h-4 w-4 text-teal-500" /> Jadwal pemindaian otomatis
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Hanya berjalan bila penjadwal global diaktifkan Super Admin di{" "}
                    <Link href="/settings/scanner" className="text-accent hover:underline">Konfigurasi Pemindai</Link>.
                  </p>
                </div>
                <span className={cn("badge", app.scanEnabled ? "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400" : "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400")}>
                  {app.scanEnabled ? "Aktif" : "Nonaktif"}
                </span>
              </div>
              <form action={updateScanSchedule} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="applicationId" value={app.id} />
                <input type="hidden" name="back" value={`/applications/${app.id}?tab=pemindaian`} />
                <label className="flex items-center gap-2 self-end text-xs text-fg">
                  <input type="checkbox" name="scanEnabled" defaultChecked={app.scanEnabled} /> Aktifkan jadwal
                </label>
                <label className="flex items-center gap-2 self-end text-xs text-fg">
                  <input type="checkbox" name="allowActiveScan" defaultChecked={app.allowActiveScan} /> Izinkan uji aktif
                </label>
                <div>
                  <label className="label">Profil</label>
                  <select name="scanProfile" defaultValue={app.scanProfile} className="input">
                    {Object.entries(SCAN_PROFILE_META).map(([key, meta]) => (
                      <option key={key} value={key}>{meta.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Interval</label>
                  <select name="scanIntervalHours" defaultValue={String(app.scanIntervalHours)} className="input">
                    <option value="24">Setiap hari</option>
                    <option value="72">Setiap 3 hari</option>
                    <option value="168">Mingguan</option>
                    <option value="720">Bulanan</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button className="btn-outline btn-sm w-full">
                    <Save className="h-3.5 w-3.5" /> Simpan Jadwal
                  </button>
                </div>
              </form>
              {app.scanEnabled && app.scanNextAt && (
                <p className="mt-2 text-[10px] text-muted">
                  Pemindaian berikutnya: {formatDateTime(app.scanNextAt)}
                  {app.scanLastAt ? ` · terakhir ${formatDateTime(app.scanLastAt)}` : ""}
                </p>
              )}
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Kode</th>
                    <th>Profil</th>
                    <th>Temuan</th>
                    <th className="hidden sm:table-cell">Waktu</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {app.scanJobs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <ScanStatusBadge value={s.status} />
                      </td>
                      <td>
                        <Link href={`/scans/${s.id}`} className="font-mono text-[11px] font-semibold hover:text-accent">
                          {s.code}
                        </Link>
                        <span className="block truncate font-mono text-[10px] text-muted">{s.target}</span>
                      </td>
                      <td>
                        <span className="chip">{SCAN_PROFILE_META[s.profile]?.label ?? s.profile}</span>
                      </td>
                      <td className="font-semibold">{s.findingsCount}</td>
                      <td className="hidden whitespace-nowrap text-[11px] text-muted sm:table-cell">{formatDateTime(s.createdAt)}</td>
                      <td className="text-right">
                        <Link href={`/scans/${s.id}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-accent">
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {app.scanJobs.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          icon={Radar}
                          title="Belum ada pemindaian"
                          description="Jalankan pemindaian untuk memetakan keamanan aplikasi ini. Temuan akan muncul otomatis."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <Paperclip className="h-4 w-4 text-teal-500" /> Hasil pemindaian pihak ketiga
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Unggah laporan Acunetix, Nessus, Burp, ZAP, dan sejenisnya. Berkas PDF ikut digabungkan ke laporan PDF
                  aplikasi ini.
                </p>
              </div>
              {staff && (
                <ExternalScanForm
                  fixedApp={{ id: app.id, name: app.name, opdName: app.opd.name }}
                  back={`/applications/${app.id}?tab=pemindaian`}
                  title="Unggah hasil pemindaian pihak ketiga"
                  trigger={
                    <button className="btn-outline btn-sm">
                      <Upload className="h-3.5 w-3.5" /> Unggah hasil
                    </button>
                  }
                />
              )}
            </div>
            {app.externalScans.length === 0 ? (
              <EmptyState
                icon={Paperclip}
                title="Belum ada hasil pemindaian eksternal"
                description="Unggah laporan dari alat pihak ketiga agar tercatat dan masuk ke laporan PDF aplikasi."
              />
            ) : (
              <div className="divide-y divide-line">
                {app.externalScans.map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip text-[10px]">
                          {EXTERNAL_SCAN_TOOL_META[e.tool]?.label ?? e.tool}
                        </span>
                        <span className="font-mono text-[10px] text-muted">{e.code}</span>
                        {e.riskScore != null && <span className="chip text-[10px]">Risiko {e.riskScore}</span>}
                      </div>
                      <p className="mt-1 truncate text-[12.5px] font-medium text-fg">{e.title}</p>
                      <p className="truncate text-[10.5px] text-muted">
                        {formatDate(e.scanDate)} · {e.findingsCount} temuan ({e.criticalCount} kritis, {e.highCount} tinggi)
                        · {e.fileName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <a
                        href={`/api/external-scans/${e.id}/file`}
                        className="btn-ghost btn-sm"
                        title={`Unduh ${e.fileName}`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      {staff && (
                        <ExternalScanEditForm
                          back={`/applications/${app.id}?tab=pemindaian`}
                          scan={{
                            id: e.id,
                            title: e.title,
                            tool: e.tool,
                            scanDate: e.scanDate ? e.scanDate.toISOString().slice(0, 10) : null,
                            criticalCount: e.criticalCount,
                            highCount: e.highCount,
                            mediumCount: e.mediumCount,
                            lowCount: e.lowCount,
                            infoCount: e.infoCount,
                            riskScore: e.riskScore,
                            notes: e.notes,
                            importedCount: e._count.vulnerabilities,
                          }}
                          trigger={
                            <button className="btn-ghost btn-sm" title="Ubah metadata">
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          }
                        />
                      )}
                      {isAdmin && (
                        <form action={deleteExternalScan}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="back" value={`/applications/${app.id}?tab=pemindaian`} />
                          <ConfirmSubmit
                            message={`Hapus hasil pemindaian ${e.code}? Berkas akan dihapus permanen.`}
                            className="btn-ghost btn-sm text-rose-500 hover:text-rose-600"
                            title="Hapus hasil pemindaian"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "asesmen" && (
        <div className="grid gap-4 md:grid-cols-2">
          {app.assessments.map((a) => (
            <Link key={a.id} href={`/assessments/${a.id}`} className="card-hover p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] text-muted">{a.code}</span>
                  <h3 className="mt-1 text-sm font-semibold">{a.title}</h3>
                  <p className="mt-0.5 text-[11px] text-muted">{ASSESSMENT_TYPE_META[a.type]?.label}</p>
                </div>
                <AssessmentStatusBadge value={a.status} />
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <Users className="h-3.5 w-3.5" /> {a.assessor?.name ?? "Belum ditugaskan"}
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="text-muted">{a._count.vulnerabilities} temuan</span>
                  <span className="font-semibold text-fg">Risiko {a.riskScore ?? "—"}</span>
                </div>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
                <CalendarDays className="h-3 w-3" /> {formatDate(a.startedAt)} — {a.completedAt ? formatDate(a.completedAt) : "berlangsung"}
              </p>
            </Link>
          ))}
          {app.assessments.length === 0 && (
            <div className="card md:col-span-2">
              <EmptyState icon={ScanSearch} title="Belum ada asesmen" description="Asesmen keamanan akan dijadwalkan setelah pengajuan direview." />
            </div>
          )}
        </div>
      )}

      {tab === "sertifikat" && (
        <div>
          {app.certificate ? (
            <div className="grid gap-4 xl:grid-cols-12">
              <div className="card overflow-hidden xl:col-span-8">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                  <div>
                    <h2 className="text-sm font-semibold">Sertifikat Keamanan</h2>
                    <p className="text-xs text-muted">Watermark resmi Diskominfo Kabupaten Ciamis</p>
                  </div>
                  <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> {app.certificate.status}
                  </span>
                </div>
                <div className="bg-[#070911] p-6">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/watermark/${app.certificate.code}?format=png`}
                    alt={`Watermark ${app.certificate.code}`}
                    className="mx-auto w-full max-w-2xl rounded-xl"
                  />
                </div>
                <div className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted">Kode sertifikat</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold">{app.certificate.code}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted">Masa berlaku</p>
                    <p className="mt-0.5 text-sm font-semibold">{formatDate(app.certificate.expiresAt)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted">Diterbitkan</p>
                    <p className="mt-0.5 text-sm">{formatDate(app.certificate.issuedAt)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted">Verifikasi</p>
                    <p className="mt-0.5 text-sm">{app.certificate.verificationCount} kali</p>
                  </div>
                </div>
              </div>
              <div className="space-y-4 xl:col-span-4">
                <div className="card p-5">
                  <h3 className="text-sm font-semibold">Pasang di Website OPD</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Salin kode berikut dan tempelkan pada footer website aplikasi Anda.
                  </p>
                  <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-[10px] leading-relaxed text-muted">
{`<a href="${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/verify/${app.certificate.code}" target="_blank">
  <img src="${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/watermark/${app.certificate.code}?format=png" width="240" alt="Terverifikasi LINMAS" />
</a>`}
                  </pre>
                  <div className="mt-2 flex gap-2">
                    <CopyButton text={`<a href="${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/verify/${app.certificate.code}" target="_blank"><img src="${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/watermark/${app.certificate.code}?format=png" width="240" alt="Terverifikasi LINMAS" /></a>`} label="Salin embed" />
                    <a href={`/api/watermark/${app.certificate.code}?format=png&download=1`} className="btn-outline btn-sm">
                      <Award className="h-3.5 w-3.5" /> Unduh
                    </a>
                  </div>
                </div>
                <div className="card p-5">
                  <h3 className="text-sm font-semibold">Verifikasi Publik</h3>
                  <p className="mt-1 text-xs text-muted">Pindai QR pada watermark atau buka tautan berikut.</p>
                  <Link href={`/verify/${app.certificate.code}`} target="_blank" className="btn-outline btn-sm mt-3 w-full">
                    <ExternalLink className="h-3.5 w-3.5" /> Buka Halaman Verifikasi
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="card">
              <EmptyState
                icon={Award}
                title="Belum ada sertifikat"
                description={
                  canIssue
                    ? "Aplikasi telah disetujui. Terbitkan sertifikat untuk menghasilkan watermark resmi."
                    : "Sertifikat akan diterbitkan setelah aplikasi lulus asesmen keamanan."
                }
                action={canIssue ? <Link href={`/applications/${app.id}`} className="btn-primary btn-sm">Terbitkan dari header</Link> : undefined}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}