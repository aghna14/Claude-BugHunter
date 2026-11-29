import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileClock,
  Inbox,
  Send,
  ShieldAlert,
  Timer,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { formatDate, fromNow } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { AppStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";

export default async function SubmissionsPage() {
  const user = await requireUser();
  const scoped = user.role === "OPD" && user.opdId;

  const [queue, history, approvedCount, rejectedCount, revisionCount] = await Promise.all([
    prisma.application.findMany({
      where: { status: { in: ["SUBMITTED", "REVIEW"] }, ...(scoped ? { opdId: user.opdId! } : {}) },
      include: { opd: true, createdBy: true, _count: { select: { vulnerabilities: true } } },
      orderBy: { submittedAt: "asc" },
    }),
    prisma.application.findMany({
      where: {
        status: { in: ["APPROVED", "REVISION", "REJECTED", "CERTIFIED"] },
        ...(scoped ? { opdId: user.opdId! } : {}),
      },
      include: { opd: true, reviewer: true },
      orderBy: { reviewedAt: "desc" },
      take: 8,
    }),
    prisma.application.count({ where: { status: "APPROVED", ...(scoped ? { opdId: user.opdId! } : {}) } }),
    prisma.application.count({ where: { status: "REJECTED", ...(scoped ? { opdId: user.opdId! } : {}) } }),
    prisma.application.count({ where: { status: "REVISION", ...(scoped ? { opdId: user.opdId! } : {}) } }),
  ]);

  const stats = [
    { label: "Menunggu review", value: queue.length, icon: Inbox, tone: "text-indigo-500", bg: "bg-indigo-500/10" },
    { label: "Disetujui", value: approvedCount, icon: CheckCircle2, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Perlu perbaikan", value: revisionCount, icon: FileClock, tone: "text-amber-500", bg: "bg-amber-500/10" },
    { label: "Ditolak", value: rejectedCount, icon: XCircle, tone: "text-rose-500", bg: "bg-rose-500/10" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengajuan Aplikasi"
        description="Kelola pengajuan aplikasi baru dari perangkat daerah dan pantau riwayat keputusannya."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Pengajuan" }]}
        actions={
          <Link href="/applications/new" className="btn-primary">
            <Send className="h-4 w-4" /> Buat Pengajuan
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className={`grid h-9 w-9 place-items-center rounded-lg ${s.bg}`}>
              <s.icon className={`h-4 w-4 ${s.tone}`} />
            </span>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Antrean Review</h2>
            <p className="text-xs text-muted">Pengajuan yang memerlukan verifikasi tim Diskominfo.</p>
          </div>
          <span className="badge bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400">{queue.length} antrean</span>
        </div>

        {queue.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={ClipboardCheck}
              title="Antrean review kosong"
              description="Semua pengajuan telah diproses. Pengajuan baru akan muncul di sini."
            />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {queue.map((app) => {
              const waiting = Math.max(0, Math.round((Date.now() - (app.submittedAt?.getTime() ?? Date.now())) / 86400000));
              return (
                <div key={app.id} className="card-hover flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[11px] font-bold text-white"
                        style={{ background: `linear-gradient(135deg, ${app.opd.color}, ${app.opd.color}aa)` }}
                      >
                        {app.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/applications/${app.id}`} className="block truncate text-sm font-semibold hover:text-accent">
                          {app.name}
                        </Link>
                        <p className="truncate text-[11px] text-muted">{app.opd.name}</p>
                      </div>
                    </div>
                    <AppStatusBadge value={app.status} />
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">
                    {app.submissionNote || app.description || "Tidak ada catatan pengajuan."}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                    <span className="chip"><Clock className="h-3 w-3" /> Menunggu {waiting} hari</span>
                    <span className="chip"><ShieldAlert className="h-3 w-3" /> {app._count.vulnerabilities} temuan</span>
                    <span className="chip">Diajukan {formatDate(app.submittedAt, "d MMM")}</span>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="flex items-center gap-1.5 text-[10px] text-muted">
                      <Timer className="h-3 w-3" /> {app.createdBy?.name ?? "Operator OPD"}
                    </span>
                    <Link href={`/applications/${app.id}`} className="btn-outline btn-sm">
                      {user.role === "OPD" ? "Lihat" : "Review"} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">Riwayat Keputusan</h2>
          <p className="text-xs text-muted">Pengajuan yang telah direview sebelumnya.</p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Aplikasi</th>
                <th className="hidden md:table-cell">Perangkat Daerah</th>
                <th>Status</th>
                <th className="hidden lg:table-cell">Direview oleh</th>
                <th className="hidden sm:table-cell">Tanggal</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {history.map((app) => (
                <tr key={app.id}>
                  <td className="max-w-[260px]">
                    <Link href={`/applications/${app.id}`} className="block truncate text-[13px] font-medium hover:text-accent">{app.name}</Link>
                    <span className="block truncate text-[10px] text-muted">{app.techStack ?? app.url}</span>
                  </td>
                  <td className="hidden max-w-[200px] md:table-cell"><span className="block truncate text-xs">{app.opd.name}</span></td>
                  <td><AppStatusBadge value={app.status} /></td>
                  <td className="hidden text-xs text-muted lg:table-cell">{app.reviewer?.name ?? "—"}</td>
                  <td className="hidden whitespace-nowrap text-[11px] text-muted sm:table-cell">{fromNow(app.reviewedAt)}</td>
                  <td className="text-right">
                    <Link href={`/applications/${app.id}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-accent">
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr><td colSpan={6}><EmptyState icon={FileClock} title="Belum ada riwayat" description="Keputusan review akan tercatat di sini." /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}