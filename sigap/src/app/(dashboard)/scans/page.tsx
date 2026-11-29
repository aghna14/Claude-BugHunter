import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ArrowRight, CheckCircle2, FileText, Filter, Loader2, Radar, ShieldCheck, X } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { SCAN_PROFILE_META, SCAN_STATUS_META } from "@/lib/constants";
import { cn, fromNow } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { ScanStatusBadge } from "@/components/badges";
import { ScanForm } from "@/components/scan-form";
import { EmptyState } from "@/components/empty-state";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export default async function ScansPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const sp = await searchParams;
  const status = single(sp.status) ?? "";
  const appId = single(sp.app) ?? "";

  const where: Prisma.ScanJobWhereInput = {};
  if (status && SCAN_STATUS_META[status]) where.status = status as never;
  if (appId) where.applicationId = appId;

  const [jobs, apps, statusGroups, aggregate] = await Promise.all([
    prisma.scanJob.findMany({
      where,
      include: { application: { include: { opd: true } }, triggeredBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.application.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, url: true, opd: { select: { name: true } } },
    }),
    prisma.scanJob.groupBy({ by: ["status"], _count: true }),
    prisma.scanJob.aggregate({ _sum: { findingsCount: true }, _count: true }),
  ]);

  const countOf = (s: string) => statusGroups.find((g) => g.status === s)?._count ?? 0;
  const running = countOf("QUEUED") + countOf("RUNNING");
  const done = countOf("DONE");
  const totalFindings = aggregate._sum.findingsCount ?? 0;
  const appOptions = apps.map((a) => ({ id: a.id, name: a.name, opdName: a.opd.name, url: a.url }));

  const cards = [
    { label: "Total pemindaian", value: aggregate._count, icon: Radar, tone: "text-indigo-500" },
    { label: "Antrean / berjalan", value: running, icon: Loader2, tone: "text-amber-500" },
    { label: "Selesai", value: done, icon: CheckCircle2, tone: "text-emerald-500" },
    { label: "Temuan tercatat", value: totalFindings, icon: ShieldCheck, tone: "text-violet-500" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pemindaian Keamanan"
        description="Jalankan pemindaian otomatis (cek bawaan + adapter Claude-BugHunter) dan catat temuannya langsung ke tabel kerentanan."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Pemindaian" }]}
        actions={
          <ScanForm
            apps={appOptions}
            back="/scans"
            trigger={
              <button className="btn-primary">
                <Radar className="h-4 w-4" /> Pemindaian Baru
              </button>
            }
          />
        }
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card flex items-center gap-3 p-3.5">
            <span className={cn("grid h-9 w-9 place-items-center rounded-xl bg-surface-2", c.tone)}>
              <c.icon className={cn("h-4 w-4", c.icon === Loader2 && running > 0 && "animate-spin")} />
            </span>
            <div>
              <p className="text-xl font-bold leading-none">{c.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <select name="status" defaultValue={status} className="input lg:w-48">
            <option value="">Semua status</option>
            {Object.entries(SCAN_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
          <select name="app" defaultValue={appId} className="input lg:w-72">
            <option value="">Semua aplikasi</option>
            {appOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} — {a.opdName}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-outline shrink-0">
            <Filter className="h-4 w-4" /> Terapkan
          </button>
          {(status || appId) && (
            <Link href="/scans" className="btn-ghost shrink-0 text-muted">
              <X className="h-4 w-4" /> Reset
            </Link>
          )}
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs text-muted">
            Menampilkan <span className="font-semibold text-fg">{jobs.length}</span> pekerjaan pemindaian terakhir
          </p>
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted">
            <Radar className="h-3 w-3" /> Mesin: cek bawaan + Claude-BugHunter
          </p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Pemindaian</th>
                <th className="hidden md:table-cell">Aplikasi</th>
                <th className="hidden lg:table-cell">Profil</th>
                <th>Temuan</th>
                <th className="hidden xl:table-cell">Waktu</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>
                    <ScanStatusBadge value={j.status} />
                  </td>
                  <td className="max-w-[300px]">
                    <Link href={`/scans/${j.id}`} className="group block">
                      <span className="block font-mono text-[11px] font-semibold text-fg group-hover:text-accent">{j.code}</span>
                      <span className="mt-0.5 block truncate font-mono text-[10px] text-muted">{j.target}</span>
                    </Link>
                  </td>
                  <td className="hidden max-w-[220px] md:table-cell">
                    <Link href={`/applications/${j.applicationId}`} className="block truncate text-xs font-medium text-fg hover:text-accent">
                      {j.application.name}
                    </Link>
                    <span className="block truncate text-[10px] text-muted">{j.application.opd.name}</span>
                  </td>
                  <td className="hidden lg:table-cell">
                    <span className="chip">{SCAN_PROFILE_META[j.profile]?.label ?? j.profile}</span>
                  </td>
                  <td>
                    <span className={cn("text-sm font-bold", j.findingsCount > 0 ? "text-fg" : "text-muted")}>{j.findingsCount}</span>
                  </td>
                  <td className="hidden xl:table-cell">
                    <span className="block text-[11px] text-fg">{fromNow(j.createdAt)}</span>
                    <span className="block text-[10px] text-muted">oleh {j.triggeredBy?.name ?? "sistem"}</span>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-0.5">
                      <a
                        href={`/api/reports/scan/${j.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent"
                        title="Ekspor laporan PDF"
                      >
                        <FileText className="h-4 w-4" />
                      </a>
                      <Link
                        href={`/scans/${j.id}`}
                        className="inline-flex rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent"
                        title="Lihat detail"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
              {jobs.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={Radar}
                      title="Belum ada pemindaian"
                      description="Jalankan pemindaian pertama untuk memetakan keamanan aplikasi OPD. Temuan akan otomatis masuk ke tabel kerentanan."
                      action={
                        <ScanForm
                          apps={appOptions}
                          back="/scans"
                          trigger={
                            <button className="btn-primary btn-sm">
                              <Radar className="h-3.5 w-3.5" /> Mulai sekarang
                            </button>
                          }
                        />
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <span>
          Pemindaian hanya berjalan atas otorisasi operator dan target divalidasi terhadap SSRF (alamat internal/privat
          diblokir kecuali <code className="font-mono">SCANNER_ALLOW_PRIVATE=true</code>). Temuan yang identik dengan temuan aktif
          sebelumnya otomatis dilewati.
        </span>
      </div>
    </div>
  );
}