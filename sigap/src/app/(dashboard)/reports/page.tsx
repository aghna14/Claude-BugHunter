import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  Boxes,
  Building2,
  CalendarDays,
  Download,
  FileBarChart,
  FileText,
  Filter,
  Layers,
  Paperclip,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { APP_STATUS_META, OPEN_VULN_STATUSES, SEVERITIES, SEVERITY_META } from "@/lib/constants";
import { cn, formatDate, formatDateTime, percent } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { SeverityDonut, OpdBarChart } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await requireUser();
  const opdFilter = user.role === "OPD" && user.opdId ? { opdId: user.opdId } : {};

  const [apps, opds, reports, severityGroups, statusGroups, certStats, vulnList, totalVulns, totalReports, totalExternalScans] = await Promise.all([
    prisma.application.findMany({
      where: opdFilter,
      include: { opd: true, _count: { select: { vulnerabilities: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.report.findMany({ orderBy: { generatedAt: "desc" }, take: 12, include: { createdBy: { select: { name: true } } } }),
    prisma.vulnerability.groupBy({ by: ["severity"], where: { application: opdFilter }, _count: true }),
    prisma.application.groupBy({ by: ["status"], where: opdFilter, _count: true }),
    prisma.certificate.groupBy({ by: ["status"], where: { application: opdFilter }, _count: true }),
    prisma.vulnerability.findMany({
      where: { application: opdFilter },
      select: {
        id: true,
        title: true,
        severity: true,
        cvss: true,
        application: { select: { id: true, name: true, opd: { select: { name: true } } } },
      },
      orderBy: { publishedAt: "desc" },
      take: 6,
    }),
    prisma.vulnerability.count({ where: { application: opdFilter } }),
    prisma.report.count(),
    prisma.externalScan.count({ where: { application: opdFilter } }),
  ]);

  const openVulns = await prisma.vulnerability.count({
    where: { status: { in: [...OPEN_VULN_STATUSES] }, application: opdFilter },
  });

  const sev = (s: string) => severityGroups.find((g) => g.severity === s)?._count ?? 0;
  const sevData = SEVERITIES.map((s) => ({ name: SEVERITY_META[s].label, value: sev(s), color: SEVERITY_META[s].color })).filter(
    (d) => d.value > 0,
  );
  const certActive = certStats.find((c) => c.status === "ACTIVE")?._count ?? 0;
  const certifiedApps = statusGroups.find((g) => g.status === "CERTIFIED")?._count ?? 0;
  const totalApps = statusGroups.reduce((s, g) => s + g._count, 0);

  const opdBar = await prisma.opd.findMany({
    where: opdFilter.opdId ? { id: opdFilter.opdId } : {},
    select: {
      name: true,
      color: true,
      _count: { select: { applications: true } },
      applications: { select: { _count: { select: { vulnerabilities: true } } } },
    },
    orderBy: { name: "asc" },
    take: 8,
  });
  const barData = opdBar
    .map((o) => ({
      name: o.name.replace(/^(Dinas|Badan|Sekretariat|Inspektorat)\s+/i, "").slice(0, 14),
      value: o.applications.reduce((s, a) => s + a._count.vulnerabilities, 0),
      color: o.color,
    }))
    .filter((d) => d.value > 0)
    .slice(0, 8);

  const catalog = [
    {
      title: "Rekapitulasi Kerentanan",
      desc: "Seluruh temuan dengan severity, CVSS, status, dan tenggat SLA.",
      icon: ShieldAlert,
      tone: "text-rose-500",
      bg: "bg-rose-500/10",
      href: "/api/reports/vulnerabilities",
      meta: `${totalVulns} temuan · ${openVulns} terbuka`,
    },
    {
      title: "Inventaris Aplikasi",
      desc: "Daftar aplikasi OPD beserta status sertifikasi dan jumlah temuan.",
      icon: Boxes,
      tone: "text-indigo-500",
      bg: "bg-indigo-500/10",
      href: "/api/reports/applications",
      meta: `${totalApps} aplikasi · ${certifiedApps} tersertifikasi`,
    },
    {
      title: "Rekapitulasi Sertifikat",
      desc: "Sertifikat aktif, kedaluwarsa, dicabut, dan statistik verifikasi publik.",
      icon: Award,
      tone: "text-amber-500",
      bg: "bg-amber-500/10",
      href: "/api/reports/certificates",
      meta: `${certActive} sertifikat aktif`,
    },
    {
      title: "Pemindaian Eksternal",
      desc: "Hasil pemindaian pihak ketiga (Acunetix, Nessus, Burp) beserta ringkasan temuannya.",
      icon: Paperclip,
      tone: "text-teal-500",
      bg: "bg-teal-500/10",
      href: "/api/reports/external-scans",
      meta: `${totalExternalScans} berkas terunggah`,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan & Analitik"
        description="Hasilkan laporan PDF resmi dan pantau indikator keamanan aplikasi perangkat daerah."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Laporan" }]}
        actions={
          <a href="/api/reports/vulnerabilities" target="_blank" className="btn-primary">
            <Download className="h-4 w-4" /> Unduh Rekap PDF
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total temuan", value: totalVulns, icon: ShieldAlert, tone: "text-rose-500", bg: "bg-rose-500/10" },
          { label: "Temuan terbuka", value: openVulns, icon: TrendingUp, tone: "text-amber-500", bg: "bg-amber-500/10" },
          { label: "Aplikasi tersertifikasi", value: certifiedApps, icon: Award, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
          { label: "Laporan dihasilkan", value: totalReports, icon: FileBarChart, tone: "text-indigo-500", bg: "bg-indigo-500/10" },
        ].map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className={cn("grid h-9 w-9 place-items-center rounded-lg", s.bg)}>
              <s.icon className={cn("h-4 w-4", s.tone)} />
            </span>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Laporan Siap Unduh</h2>
                <p className="text-xs text-muted">Dokumen PDF resmi dengan kop LINMAS Ciamis.</p>
              </div>
              <span className="chip">
                <Sparkles className="h-3 w-3" /> PDF resmi
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {catalog.map((c) => (
                <a key={c.title} href={c.href} target="_blank" className="card-hover group flex flex-col p-4">
                  <span className={cn("mb-3 grid h-9 w-9 place-items-center rounded-lg", c.bg)}>
                    <c.icon className={cn("h-4 w-4", c.tone)} />
                  </span>
                  <h3 className="text-[13px] font-semibold group-hover:text-accent">{c.title}</h3>
                  <p className="mt-1 flex-1 text-[11px] leading-relaxed text-muted">{c.desc}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[10px] text-muted">
                    <span>{c.meta}</span>
                    <Download className="h-3.5 w-3.5 text-accent" />
                  </div>
                </a>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Filter className="h-4 w-4 text-accent" />
              <div>
                <h2 className="text-sm font-semibold">Rekap Kerentanan dengan Filter</h2>
                <p className="text-[11px] text-muted">Pilih kriteria, lalu unduh laporan sesuai filter.</p>
              </div>
            </div>
            <form method="get" action="/api/reports/vulnerabilities" target="_blank" className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Pencarian (judul, kode, aplikasi)</label>
                <input name="q" className="input" placeholder="Contoh: injection" />
              </div>
              <div>
                <label className="label">Severity</label>
                <select name="severity" className="input">
                  <option value="">Semua severity</option>
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {SEVERITY_META[s].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select name="status" className="input">
                  <option value="">Semua status</option>
                  <option value="open">Terbuka</option>
                  <option value="REMEDIATED">Selesai diperbaiki</option>
                  <option value="VERIFIED">Terverifikasi</option>
                  <option value="CLOSED">Ditutup</option>
                </select>
              </div>
              {user.role !== "OPD" && (
                <div className="sm:col-span-2">
                  <label className="label">Perangkat daerah</label>
                  <select name="opd" className="input">
                    <option value="">Semua OPD</option>
                    {opds.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2 flex justify-end">
                <button type="submit" className="btn-primary">
                  <FileText className="h-4 w-4" /> Buat Laporan PDF
                </button>
              </div>
            </form>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">Riwayat Laporan</h2>
                <p className="text-xs text-muted">Laporan yang dihasilkan melalui sistem.</p>
              </div>
              <span className="text-[10px] uppercase tracking-wider text-muted">{totalReports} total</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Laporan</th>
                    <th className="hidden sm:table-cell">Jenis</th>
                    <th className="hidden md:table-cell">Dibuat oleh</th>
                    <th>Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="max-w-[300px]">
                        <p className="truncate text-[13px] font-medium">{r.title}</p>
                        <p className="font-mono text-[10px] text-muted">{r.code}</p>
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="chip">{r.type}</span>
                      </td>
                      <td className="hidden text-xs text-muted md:table-cell">{r.createdBy?.name ?? "Sistem"}</td>
                      <td className="whitespace-nowrap text-[11px] text-muted">{formatDateTime(r.generatedAt)}</td>
                    </tr>
                  ))}
                  {reports.length === 0 && (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState icon={FileBarChart} title="Belum ada laporan" description="Laporan yang Anda unduh akan tercatat di sini." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <div className="card p-5">
            <h2 className="mb-1 text-sm font-semibold">Distribusi Severity</h2>
            <p className="text-[11px] text-muted">Seluruh temuan pada cakupan Anda.</p>
            <div className="mt-4">
              <SeverityDonut data={sevData} total={totalVulns} />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-1 text-sm font-semibold">Temuan per Perangkat Daerah</h2>
            <p className="text-[11px] text-muted">Delapan OPD dengan temuan terbanyak.</p>
            <div className="mt-4">
              {barData.length > 0 ? <OpdBarChart data={barData} /> : <p className="text-[11px] text-muted">Belum ada data.</p>}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Cakupan Sertifikasi</h2>
            <div className="flex items-center gap-4">
              <div
                className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full"
                style={{ background: `conic-gradient(#10b981 ${percent(certifiedApps, totalApps)}%, var(--line) 0)` }}
              >
                <div className="grid h-16 w-16 place-items-center rounded-full bg-card">
                  <span className="text-lg font-bold">{percent(certifiedApps, totalApps)}%</span>
                </div>
              </div>
              <div className="text-xs text-muted">
                <p className="font-semibold text-fg">{certifiedApps} dari {totalApps} aplikasi</p>
                <p className="mt-1 leading-relaxed">telah lulus asesmen keamanan dan memperoleh sertifikat resmi.</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
              {Object.entries(APP_STATUS_META).map(([key, meta]) => {
                const c = statusGroups.find((g) => g.status === key)?._count ?? 0;
                if (!c) return null;
                return (
                  <span key={key} className="chip text-[10px]">
                    <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} /> {meta.label} {c}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Laporan per Aplikasi</h2>
              <Layers className="h-4 w-4 text-muted" />
            </div>
            <div className="space-y-1.5">
              {apps.slice(0, 6).map((a) => (
                <a
                  key={a.id}
                  href={`/api/reports/application/${a.id}`}
                  target="_blank"
                  className="group flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-[11px] transition-colors hover:border-accent/30 hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-fg group-hover:text-accent">{a.name}</span>
                    <span className="block truncate text-[10px] text-muted">{a.opd.name}</span>
                  </span>
                  <Download className="h-3.5 w-3.5 shrink-0 text-muted group-hover:text-accent" />
                </a>
              ))}
              {apps.length === 0 && <p className="text-[11px] text-muted">Belum ada aplikasi.</p>}
            </div>
            {apps.length > 6 && (
              <Link href="/applications" className="mt-3 flex items-center justify-between text-[11px] font-medium text-accent hover:underline">
                Lihat semua aplikasi <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>

          <div className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <BarChart3 className="h-4 w-4 text-accent" /> Temuan Terbaru
            </h2>
            <div className="space-y-2">
              {vulnList.map((v) => (
                <div key={v.id} className="flex items-start gap-2">
                  <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", SEVERITY_META[v.severity].dot)} />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-medium text-fg">{v.title}</p>
                    <p className="truncate text-[10px] text-muted">
                      {v.application.name} · CVSS {v.cvss?.toFixed(1) ?? "—"}
                    </p>
                  </div>
                </div>
              ))}
              {vulnList.length === 0 && <p className="text-[11px] text-muted">Belum ada temuan.</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-[11px] text-muted">
        <span className="flex items-center gap-2">
          <CalendarDays className="h-3.5 w-3.5" /> Laporan dibuat otomatis dengan tanggal cetak hari ini.
        </span>
        <span className="flex items-center gap-2">
          <Building2 className="h-3.5 w-3.5" /> {user.opd?.name ?? "Diskominfo Kabupaten Ciamis"}
        </span>
      </div>
    </div>
  );
}