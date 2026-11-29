import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Inbox,
  Plus,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Boxes,
  RefreshCw,
  XCircle,
  UserPlus,
  Gauge,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { OPEN_VULN_STATUSES, SEVERITY_META } from "@/lib/constants";
import { cn, daysUntil, firstName, formatDate, fromNow, percent } from "@/lib/utils";
import { TrendChart, SeverityDonut, OpdBarChart } from "@/components/charts";
import { SeverityBadge, VulnStatusBadge, AppStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";

const activityIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  award: Award,
  "file-plus": FilePlus2,
  "shield-check": ShieldCheck,
  "alert-triangle": AlertTriangle,
  refresh: RefreshCw,
  "check-circle": CheckCircle2,
  download: Download,
  "x-circle": XCircle,
  "user-plus": UserPlus,
  "file-text": FileText,
};

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  children,
  href,
}: {
  label: string;
  value: string | number;
  sub: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone: "indigo" | "amber" | "rose" | "emerald";
  children?: React.ReactNode;
  href?: string;
}) {
  const tones = {
    indigo: { icon: "text-indigo-500 bg-indigo-500/10", glow: "from-indigo-500/10" },
    amber: { icon: "text-amber-500 bg-amber-500/10", glow: "from-amber-500/10" },
    rose: { icon: "text-rose-500 bg-rose-500/10", glow: "from-rose-500/10" },
    emerald: { icon: "text-emerald-500 bg-emerald-500/10", glow: "from-emerald-500/10" },
  }[tone];

  const inner = (
    <div className="card group relative overflow-hidden p-5 transition-all hover:border-accent/30">
      <div className={cn("pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br to-transparent blur-2xl", tones.glow)} />
      <div className="relative flex items-start justify-between">
        <p className="text-[12px] font-medium text-muted">{label}</p>
        <span className={cn("grid h-8 w-8 place-items-center rounded-lg", tones.icon)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="relative mt-3 text-[30px] font-bold leading-none tracking-tight">{value}</p>
      <div className="relative mt-2.5 text-[11px] leading-relaxed text-muted">{sub}</div>
      {children}
    </div>
  );

  return href ? <Link href={href}>{inner}</Link> : inner;
}

export default async function DashboardPage() {
  const user = await requireUser();
  const scoped = user.role === "OPD" && user.opdId;
  const opdFilter = scoped ? { opdId: user.opdId! } : {};

  const [appCount, appStatuses, allVulns, recentVulns, urgent, activities, pendingApps, certCount, certExpiring] =
    await Promise.all([
      prisma.application.count({ where: opdFilter }),
      prisma.application.groupBy({ by: ["status"], where: opdFilter, _count: true }),
      prisma.vulnerability.findMany({
        where: { application: opdFilter },
        select: {
          id: true,
          severity: true,
          status: true,
          publishedAt: true,
          remediatedAt: true,
          dueDate: true,
          application: { select: { name: true, opd: { select: { name: true, color: true } } } },
        },
      }),
      prisma.vulnerability.findMany({
        where: { application: opdFilter },
        include: { application: { include: { opd: true } } },
        orderBy: { publishedAt: "desc" },
        take: 6,
      }),
      prisma.vulnerability.findMany({
        where: { status: { in: [...OPEN_VULN_STATUSES] }, application: opdFilter },
        include: { application: { include: { opd: true } } },
        orderBy: { dueDate: "asc" },
        take: 4,
      }),
      prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { user: true } }),
      prisma.application.findMany({
        where: { status: { in: ["SUBMITTED", "REVIEW"] }, ...opdFilter },
        include: { opd: true },
        orderBy: { submittedAt: "desc" },
        take: 3,
      }),
      prisma.certificate.count({ where: { status: "ACTIVE", application: opdFilter } }),
      prisma.certificate.count({
        where: {
          status: "ACTIVE",
          expiresAt: { lte: new Date(Date.now() + 30 * 86400000) },
          application: opdFilter,
        },
      }),
    ]);

  const statusCount = (status: string) => appStatuses.find((s) => s.status === status)?._count ?? 0;
  const certified = statusCount("CERTIFIED");
  const approved = statusCount("APPROVED");
  const openVulns = allVulns.filter((v) => (OPEN_VULN_STATUSES as readonly string[]).includes(v.status));
  const criticalHighOpen = openVulns.filter((v) => v.severity === "CRITICAL" || v.severity === "HIGH");
  const criticalOpen = openVulns.filter((v) => v.severity === "CRITICAL").length;
  const reparated = allVulns.filter((v) => ["REMEDIATED", "VERIFIED", "CLOSED"].includes(v.status));
  const overdue = openVulns.filter((v) => v.dueDate && v.dueDate < new Date());
  const compliance = percent(certified + approved, appCount);

  const fixDurations = reparated
    .filter((v) => v.remediatedAt)
    .map((v) => (v.remediatedAt!.getTime() - v.publishedAt.getTime()) / 86400000);
  const avgFix = fixDurations.length ? Math.round(fixDurations.reduce((a, b) => a + b, 0) / fixDurations.length) : 0;

  const severityData = (["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const).map((s) => ({
    name: SEVERITY_META[s].label,
    value: openVulns.filter((v) => v.severity === s).length,
    color: SEVERITY_META[s].color,
  }));

  const monthKeys: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    monthKeys.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("id-ID", { month: "short" }),
    });
  }
  const trend = monthKeys.map(({ key, label }) => ({
    month: label,
    Ditemukan: allVulns.filter((v) => {
      const d = v.publishedAt;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === key;
    }).length,
    Diperbaiki: allVulns.filter((v) => {
      if (!v.remediatedAt) return false;
      const d = v.remediatedAt;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === key;
    }).length,
  }));

  const byOpd = new Map<string, { name: string; value: number; color: string }>();
  openVulns.forEach((v) => {
    const name = v.application.opd.name.replace(/^(Dinas|Badan|Sekretariat)\s+/, "");
    const existing = byOpd.get(name);
    if (existing) existing.value += 1;
    else byOpd.set(name, { name: name.length > 18 ? `${name.slice(0, 17)}…` : name, value: 1, color: v.application.opd.color });
  });
  const opdData = [...byOpd.values()].sort((a, b) => b.value - a.value).slice(0, 6);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-muted">
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 pulse-dot" />
              Monitoring aktif
            </span>
            <span className="text-muted/40">•</span>
            <span>{formatDate(now, "EEEE, d MMMM yyyy")}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            {greeting}, {firstName(user.name)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {scoped
              ? `Ringkasan keamanan aplikasi ${user.opd?.name ?? "perangkat daerah Anda"}.`
              : "Pantau postur keamanan aplikasi seluruh perangkat daerah Kabupaten Ciamis."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reports" className="btn-outline">
            <FileText className="h-4 w-4" /> Laporan
          </Link>
          <Link href="/applications/new" className="btn-primary">
            <Plus className="h-4 w-4" /> Ajukan Aplikasi
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Aplikasi"
          value={appCount}
          icon={Boxes}
          tone="indigo"
          href="/applications"
          sub={
            <span className="flex items-center gap-2">
              <span className="font-semibold text-emerald-500">{certified} tersertifikasi</span>
              <span className="text-muted/50">·</span>
              <span>{approved} menunggu sertifikat</span>
            </span>
          }
        >
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${compliance}%` }} />
          </div>
        </StatCard>

        <StatCard
          label="Kerentanan Terbuka"
          value={openVulns.length}
          icon={ShieldAlert}
          tone="amber"
          href="/vulnerabilities?status=NEW"
          sub={
            <span className="flex items-center gap-1.5">
              <span className="font-semibold text-rose-500">{criticalOpen} kritis</span>
              <span className="text-muted/50">·</span>
              <span>{criticalHighOpen.length} prioritas tinggi</span>
            </span>
          }
        >
          <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
            {severityData.map((s) => (
              <div
                key={s.name}
                className="h-full"
                style={{ width: `${openVulns.length ? (s.value / openVulns.length) * 100 : 0}%`, background: s.color }}
              />
            ))}
          </div>
        </StatCard>

        <StatCard
          label="Melewati SLA"
          value={overdue.length}
          icon={Clock}
          tone="rose"
          href="/vulnerabilities?status=NEW"
          sub={
            overdue.length > 0 ? (
              <span className="text-rose-500">Perlu eskalasi ke pimpinan OPD</span>
            ) : (
              <span className="text-emerald-500">Semua temuan dalam batas waktu</span>
            )
          }
        >
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-muted">
            <AlertTriangle className="h-3 w-3 text-amber-500" />
            {criticalHighOpen.length} temuan kritis/tinggi aktif
          </div>
        </StatCard>

        <StatCard
          label="Skor Kepatuhan"
          value={`${compliance}%`}
          icon={Gauge}
          tone="emerald"
          href="/certificates"
          sub={
            <span>
              {certCount} sertifikat aktif{certExpiring > 0 ? ` · ${certExpiring} segera kedaluwarsa` : ""}
            </span>
          }
        >
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${compliance}%` }} />
          </div>
        </StatCard>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="card p-5 xl:col-span-8">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Tren Kerentanan</h2>
              <p className="mt-0.5 text-xs text-muted">Temuan baru dan perbaikan dalam 6 bulan terakhir</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-indigo-400" /> Ditemukan</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Diperbaiki</span>
              <Link href="/vulnerabilities" className="link text-[11px]">Lihat semua</Link>
            </div>
          </div>
          <TrendChart data={trend} />
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="mb-2 flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold">Kerentanan Aktif</h2>
              <p className="mt-0.5 text-xs text-muted">Berdasarkan tingkat keparahan</p>
            </div>
            <Link href="/vulnerabilities" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg">
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-2">
            <SeverityDonut data={severityData} total={openVulns.length} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
            <div className="rounded-lg bg-surface-2/60 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-muted">Sudah diperbaiki</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-500">{reparated.length}</p>
            </div>
            <div className="rounded-lg bg-surface-2/60 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-muted">Rata-rata perbaikan</p>
              <p className="mt-0.5 text-lg font-bold">{avgFix} <span className="text-xs font-medium text-muted">hari</span></p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent findings + right rail */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="card overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Kerentanan Terbaru</h2>
              <p className="mt-0.5 text-xs text-muted">Temuan terakhir dari seluruh asesmen</p>
            </div>
            <Link href="/vulnerabilities" className="btn-outline btn-sm">
              Lihat semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Temuan</th>
                  <th className="hidden sm:table-cell">Aplikasi</th>
                  <th>Severity</th>
                  <th className="hidden md:table-cell">Status</th>
                  <th className="text-right">Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {recentVulns.map((v) => (
                  <tr key={v.id}>
                    <td className="max-w-[280px]">
                      <Link href={`/vulnerabilities/${v.id}`} className="group block">
                        <span className="block truncate text-[13px] font-medium text-fg group-hover:text-accent">{v.title}</span>
                        <span className="mt-0.5 block font-mono text-[10px] text-muted">{v.code}</span>
                      </Link>
                    </td>
                    <td className="hidden max-w-[160px] sm:table-cell">
                      <span className="block truncate text-xs text-fg">{v.application.name}</span>
                      <span className="block truncate text-[10px] text-muted">{v.application.opd.name}</span>
                    </td>
                    <td><SeverityBadge value={v.severity} /></td>
                    <td className="hidden md:table-cell"><VulnStatusBadge value={v.status} /></td>
                    <td className="whitespace-nowrap text-right text-[11px] text-muted">{formatDate(v.publishedAt, "d MMM")}</td>
                  </tr>
                ))}
                {recentVulns.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState icon={ShieldCheck} title="Belum ada temuan" description="Semua aplikasi dalam kondisi aman." />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Perlu Tindakan</h2>
              <span className="badge bg-rose-500/10 text-rose-500 ring-rose-500/20 dark:text-rose-400">{urgent.length}</span>
            </div>
            <div className="space-y-2.5">
              {urgent.map((v) => {
                const days = daysUntil(v.dueDate);
                return (
                  <Link
                    key={v.id}
                    href={`/vulnerabilities/${v.id}`}
                    className="group flex items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/30 hover:bg-surface-2"
                  >
                    <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", SEVERITY_META[v.severity].dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-fg group-hover:text-accent">{v.title}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted">{v.application.name}</span>
                    </span>
                    <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold", days < 0 ? "bg-rose-500/15 text-rose-500" : "bg-surface-2 text-muted")}>
                      {days < 0 ? `${Math.abs(days)}h lewat` : `${days}h`}
                    </span>
                  </Link>
                );
              })}
              {urgent.length === 0 && <EmptyState icon={CheckCircle2} title="Tidak ada tindakan mendesak" className="py-6" />}
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Menunggu Review</h2>
              <Link href="/submissions" className="text-[11px] font-medium text-accent hover:underline">Kelola</Link>
            </div>
            <div className="space-y-2.5">
              {pendingApps.map((app) => (
                <Link
                  key={app.id}
                  href={`/applications/${app.id}`}
                  className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface-2/40 p-2.5 transition-colors hover:border-accent/30"
                >
                  <span
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[10px] font-bold text-white"
                    style={{ background: app.opd.color }}
                  >
                    <Inbox className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-fg group-hover:text-accent">{app.name}</span>
                    <span className="block truncate text-[10px] text-muted">{app.opd.name}</span>
                  </span>
                  <AppStatusBadge value={app.status} />
                </Link>
              ))}
              {pendingApps.length === 0 && (
                <p className="py-4 text-center text-xs text-muted">Tidak ada pengajuan menunggu.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* OPD + activity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="card p-5 xl:col-span-7">
          <div className="mb-2 flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold">OPD dengan Temuan Terbanyak</h2>
              <p className="mt-0.5 text-xs text-muted">Kerentanan aktif per perangkat daerah</p>
            </div>
            <Link href="/opds" className="text-[11px] font-medium text-accent hover:underline">Semua OPD</Link>
          </div>
          {opdData.length > 0 ? (
            <OpdBarChart data={opdData} />
          ) : (
            <EmptyState icon={CheckCircle2} title="Tidak ada temuan aktif" className="py-10" />
          )}
        </div>

        <div className="card p-5 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Aktivitas Terbaru</h2>
              <p className="mt-0.5 text-xs text-muted">Log audit sistem</p>
            </div>
            <Link href="/notifications" className="text-[11px] font-medium text-accent hover:underline">Detail</Link>
          </div>
          <div className="relative space-y-0">
            {activities.map((a, i) => {
              const Icon = activityIcons[a.icon ?? "activity"] ?? Activity;
              return (
                <div key={a.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                  {i < activities.length - 1 && <span className="absolute left-[13px] top-7 h-full w-px bg-line" />}
                  <span className="z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-surface-2">
                    <Icon className="h-3 w-3 text-accent" />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-xs font-medium text-fg">{a.action}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{a.detail}</p>
                    <p className="mt-1 text-[10px] text-muted/60">{fromNow(a.createdAt)}{a.user ? ` · ${a.user.name}` : ""}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}