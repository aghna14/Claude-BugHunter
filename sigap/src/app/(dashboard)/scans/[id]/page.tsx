import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  GitCompare,
  Globe,
  Radar,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canManage, requireStaff } from "@/lib/auth";
import { SCAN_PROFILE_META, SEVERITIES, SEVERITY_META } from "@/lib/constants";
import { diffSnapshots, parseSnapshot } from "@/lib/scanner/diff";
import { cn, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { ScanStatusBadge, SeverityBadge } from "@/components/badges";
import { FindingStatusSelect } from "@/components/finding-status-select";
import { ScanRunner } from "@/components/scan-runner";
import { ScanForm } from "@/components/scan-form";
import { Modal } from "@/components/modal";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { EmptyState } from "@/components/empty-state";
import { deleteScanJob, startVerificationScan } from "@/app/actions/scans";

function parseSummary(raw: string | null): {
  total?: number;
  duplicatesSkipped?: number;
  bySeverity?: Record<string, number>;
  engines?: string[];
  modules?: string[];
  purpose?: string;
  verifiedCount?: number;
  diff?: { previousCode?: string | null; newCount: number; resolvedCount: number; persistingCount: number } | null;
} {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

const PURPOSE_LABELS: Record<string, string> = {
  MANUAL: "Manual",
  SCHEDULED: "Terjadwal",
  VERIFY: "Verifikasi perbaikan",
};

const MODULE_LABELS: Record<string, string> = {
  recon: "recon permukaan",
  secrets: "kredensial",
  platform: "platform",
  openapi: "OpenAPI auth",
  "login-hardening": "login hardening",
  redirect: "open redirect",
  "auth-replay": "IDOR/BOLA",
  nuclei: "Nuclei",
};

export default async function ScanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireStaff();

  const job = await prisma.scanJob.findUnique({
    where: { id },
    include: {
      application: { include: { opd: true } },
      triggeredBy: { select: { name: true, email: true } },
      vulnerabilities: { orderBy: [{ severity: "asc" }, { publishedAt: "desc" }] },
    },
  });
  if (!job) notFound();

  const summary = parseSummary(job.summary);
  const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  for (const v of job.vulnerabilities) counts[v.severity] = (counts[v.severity] ?? 0) + 1;

  const active = job.status === "QUEUED" || job.status === "RUNNING";
  const profileMeta = SCAN_PROFILE_META[job.profile];
  const purposeLabel = PURPOSE_LABELS[job.purpose] ?? job.purpose;

  const currentSnapshot = parseSnapshot(job.snapshot);
  const previousJob = job.previousJobId
    ? await prisma.scanJob.findUnique({
        where: { id: job.previousJobId },
        select: { id: true, code: true, snapshot: true },
      })
    : null;
  const previousSnapshot = parseSnapshot(previousJob?.snapshot ?? null);
  const diff = currentSnapshot ? diffSnapshots(currentSnapshot, previousSnapshot) : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
        <Link href="/scans" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Pemindaian
        </Link>
        <span className="text-muted/40">/</span>
        <span className="font-mono text-fg">{job.code}</span>
      </div>

      <PageHeader
        title={`Pemindaian ${job.application.name}`}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">{job.target}</span>
            <span className="text-muted/40">·</span>
            <span>{profileMeta?.label ?? job.profile}</span>
            <span className="text-muted/40">·</span>
            <span>{purposeLabel}</span>
            <span className="text-muted/40">·</span>
            <span>Mesin: {job.engine}</span>
            {summary.modules?.length ? (
              <>
                <span className="text-muted/40">·</span>
                <span>Modul: {summary.modules.map((m) => MODULE_LABELS[m] ?? m).join(", ")}</span>
              </>
            ) : null}
          </span>
        }
        badge={<ScanStatusBadge value={job.status} />}
        actions={
          <>
            <a
              href={`/api/reports/scan/${job.id}`}
              target="_blank"
              rel="noreferrer"
              className="btn-outline"
            >
              <FileText className="h-4 w-4" /> Laporan PDF
            </a>
            <form action={startVerificationScan}>
              <input type="hidden" name="applicationId" value={job.application.id} />
              <input type="hidden" name="back" value={`/scans/${job.id}`} />
              <button
                className="btn-outline"
                title="Jalankan ulang lalu tutup otomatis temuan yang tidak lagi terdeteksi"
              >
                <RefreshCw className="h-4 w-4" /> Verifikasi Perbaikan
              </button>
            </form>
            <ScanForm
              fixedApp={{ id: job.application.id, name: job.application.name, opdName: job.application.opd.name, url: job.application.url }}
              back={`/scans/${job.id}`}
              title="Pemindaian baru untuk aplikasi ini"
              trigger={
                <button className="btn-outline">
                  <Radar className="h-4 w-4" /> Pemindaian Baru
                </button>
              }
            />
            {canManage(user.role) && (
              <Modal
                title="Hapus riwayat pemindaian?"
                description="Temuan yang sudah tercatat tetap tersimpan dan hanya kehilangan tautan ke pekerjaan ini."
                trigger={
                  <button className="btn-ghost text-rose-500 dark:text-rose-400" title="Hapus riwayat">
                    <Trash2 className="h-4 w-4" />
                  </button>
                }
              >
                <form action={deleteScanJob} className="space-y-4">
                  <input type="hidden" name="id" value={job.id} />
                  <p className="text-sm text-muted">
                    Menghapus <span className="font-mono font-semibold text-fg">{job.code}</span> dari riwayat.{" "}
                    {job.vulnerabilities.length} temuan tetap ada di tabel kerentanan.
                  </p>
                  <div className="flex justify-end">
                    <ConfirmSubmit message="Yakin ingin menghapus riwayat pemindaian ini?" className="btn-danger">
                      <Trash2 className="h-4 w-4" /> Hapus riwayat
                    </ConfirmSubmit>
                  </div>
                </form>
              </Modal>
            )}
          </>
        }
      />

      <ScanRunner jobId={job.id} initialStatus={job.status} initialFindings={job.findingsCount} />

      {job.error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Pemindaian gagal</p>
            <p className="mt-0.5 font-mono text-[11px] leading-relaxed">{job.error}</p>
          </div>
        </div>
      )}

      {job.status === "DONE" && job.verifiedCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-[11px]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <div>
            <p className="font-semibold">Verifikasi perbaikan selesai</p>
            <p className="mt-0.5 text-muted">
              {job.verifiedCount} temuan tidak lagi terdeteksi dan otomatis ditandai Terverifikasi. Tinjau lalu tutup bila
              perbaikan sudah dikonfirmasi.
            </p>
          </div>
        </div>
      )}

      {job.status === "DONE" && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="card col-span-2 flex items-center gap-3 p-3.5 sm:col-span-1">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-emerald-500">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xl font-bold leading-none">{summary.total ?? job.findingsCount}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">Temuan baru</p>
            </div>
          </div>
          {SEVERITIES.map((s) => (
            <div key={s} className="card flex items-center gap-2.5 p-3">
              <span className={cn("h-7 w-1 rounded-full", SEVERITY_META[s].dot)} />
              <div>
                <p className="text-base font-bold leading-none">{counts[s]}</p>
                <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">{SEVERITY_META[s].label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          {job.status === "DONE" && currentSnapshot && (
            <section className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <GitCompare className="h-4 w-4 text-indigo-500" /> Perubahan antar-pemindaian
                </h2>
                {previousJob ? (
                  <Link href={`/scans/${previousJob.id}`} className="text-[11px] text-accent hover:underline">
                    Dibandingkan dengan {previousJob.code}
                  </Link>
                ) : (
                  <span className="text-[11px] text-muted">Baseline — belum ada pembanding</span>
                )}
              </div>
              {diff ? (
                <>
                  <div className="grid grid-cols-3 gap-2 p-4">
                    <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                      <p className="text-lg font-bold leading-none text-rose-500">{diff.newFindings.length}</p>
                      <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">Baru</p>
                    </div>
                    <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                      <p className="text-lg font-bold leading-none text-emerald-500">{diff.resolved.length}</p>
                      <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">Tidak terdeteksi</p>
                    </div>
                    <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                      <p className="text-lg font-bold leading-none text-slate-500">{diff.persisting.length}</p>
                      <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">Tetap</p>
                    </div>
                  </div>
                  <div className="grid gap-4 border-t border-line p-4 lg:grid-cols-2">
                    <div>
                      <p className="mb-2 text-[11px] font-semibold text-fg">Temuan baru</p>
                      <ul className="space-y-1.5">
                        {diff.newFindings.slice(0, 8).map((e) => (
                          <li key={e.fp} className="flex items-start gap-2 text-[11px]">
                            <SeverityBadge value={e.severity} />
                            <span className="min-w-0 flex-1 truncate text-fg" title={e.title}>
                              {e.title}
                            </span>
                          </li>
                        ))}
                        {diff.newFindings.length === 0 && <li className="text-[11px] text-muted">Tidak ada temuan baru.</li>}
                        {diff.newFindings.length > 8 && (
                          <li className="text-[10px] text-muted">+{diff.newFindings.length - 8} temuan lainnya</li>
                        )}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[11px] font-semibold text-fg">Tidak terdeteksi lagi</p>
                      <ul className="space-y-1.5">
                        {diff.resolved.slice(0, 8).map((e) => (
                          <li key={e.fp} className="flex items-start gap-2 text-[11px]">
                            <SeverityBadge value={e.severity} />
                            <span className="min-w-0 flex-1 truncate text-muted line-through" title={e.title}>
                              {e.title}
                            </span>
                          </li>
                        ))}
                        {diff.resolved.length === 0 && <li className="text-[11px] text-muted">Tidak ada temuan yang hilang.</li>}
                        {diff.resolved.length > 8 && (
                          <li className="text-[10px] text-muted">+{diff.resolved.length - 8} temuan lainnya</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </>
              ) : (
                <p className="p-4 text-[11px] text-muted">Snapshot temuan belum tersedia untuk pekerjaan ini.</p>
              )}
            </section>
          )}

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Temuan dari pemindaian ini</h2>
              <span className="text-[11px] text-muted">{job.vulnerabilities.length} temuan</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Temuan</th>
                    <th className="hidden md:table-cell">Surface</th>
                    <th>Status</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {job.vulnerabilities.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <SeverityBadge value={v.severity} />
                      </td>
                      <td className="max-w-[320px]">
                        <Link href={`/vulnerabilities/${v.id}`} className="group block">
                          <span className="block truncate text-[13px] font-medium text-fg group-hover:text-accent">{v.title}</span>
                          <span className="block font-mono text-[10px] text-muted">{v.code}</span>
                        </Link>
                      </td>
                      <td className="hidden max-w-[180px] md:table-cell">
                        <span className="block truncate font-mono text-[10px] text-muted">{v.surface ?? "—"}</span>
                      </td>
                      <td>
                        <FindingStatusSelect vulnId={v.id} status={v.status} redirectTo={`/scans/${job.id}`} />
                      </td>
                      <td className="text-right">
                        <Link href={`/vulnerabilities/${v.id}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-accent">
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {job.vulnerabilities.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState
                          icon={active ? Radar : ShieldCheck}
                          title={active ? "Pemindaian sedang berjalan" : "Tidak ada temuan baru"}
                          description={
                            active
                              ? "Temuan akan muncul otomatis setelah pemindaian selesai."
                              : "Tidak ada temuan baru, atau semuanya sudah tercatat pada pemindaian sebelumnya."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {job.log && (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold">Log eksekusi</h2>
                <span className="text-[10px] uppercase tracking-wider text-muted">engine</span>
              </div>
              <pre className="max-h-72 overflow-auto bg-[#080b12] px-4 py-3 font-mono text-[10.5px] leading-relaxed text-slate-300">
                {job.log}
              </pre>
            </section>
          )}
        </div>

        <div className="space-y-4 xl:col-span-4">
          <section className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">Detail pekerjaan</h2>
            <div className="space-y-3 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Aplikasi</p>
                <Link href={`/applications/${job.application.id}`} className="mt-0.5 flex items-center gap-1.5 font-medium text-fg hover:text-accent">
                  <Globe className="h-3.5 w-3.5" /> {job.application.name}
                </Link>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Perangkat daerah</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-fg">
                  <Building2 className="h-3.5 w-3.5" /> {job.application.opd.name}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Profil</p>
                <p className="mt-0.5 font-medium text-fg">{profileMeta?.label ?? job.profile}</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{profileMeta?.description}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Mesin</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-fg">
                  <Server className="h-3.5 w-3.5" /> {job.engine}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Dipicu oleh</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-fg">
                  <UserRound className="h-3.5 w-3.5" /> {job.triggeredBy?.name ?? "sistem"}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Dijadwalkan</p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px]">
                  <CalendarDays className="h-3 w-3" /> {formatDateTime(job.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Durasi</p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px]">
                  <Clock className="h-3 w-3" /> {job.durationMs != null ? `${(job.durationMs / 1000).toFixed(1)} dtk` : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Mulai</p>
                <p className="mt-0.5 text-[11px]">{job.startedAt ? formatDateTime(job.startedAt) : "—"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Selesai</p>
                <p className="mt-0.5 text-[11px]">{job.finishedAt ? formatDateTime(job.finishedAt) : "—"}</p>
              </div>
            </div>

            {summary.duplicatesSkipped ? (
              <p className="mt-4 rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-[10px] leading-relaxed text-muted">
                {summary.duplicatesSkipped} temuan identik dilewati karena sudah tercatat sebelumnya.
              </p>
            ) : null}
          </section>

          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert className="h-4 w-4 text-amber-500" /> Catatan
            </h2>
            <ul className="space-y-2 text-[11px] leading-relaxed text-muted">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                Cek bawaan selalu berjalan (header, cookie, TLS, berkas sensitif, CORS, error).
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                Profil Mendalam menambahkan pemetaan permukaan Claude-BugHunter sebagai kandidat (INFO).
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                Modul konfirmasi (kredensial, OpenAPI auth, open redirect, IDOR/BOLA) menghasilkan temuan berbukti. Ketersediaannya diatur
                Super Admin di <Link href="/settings/scanner" className="text-accent hover:underline">Konfigurasi Pemindai</Link>.
              </li>
              <li className="flex gap-2">
                <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                Kandidat bertanda INFO belum dikonfirmasi — verifikasi manual sebelum menaikkan status.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}