import Link from "next/link";
import { Prisma } from "@prisma/client";
import {
  ArrowRight,
  Award,
  Boxes,
  CheckCircle2,
  Download,
  Filter,
  Plus,
  Search,
  ShieldAlert,
  Smartphone,
  Globe,
  Webhook,
  X,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { APP_STATUS_META, APP_TYPE_META, OPEN_VULN_STATUSES, SEVERITY_META } from "@/lib/constants";
import { cn, formatDate, percent } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { AppStatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/empty-state";

const PAGE_SIZE = 15;

const typeIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  WEBSITE: Globe,
  APLIKASI_API: Webhook,
  MOBILE: Smartphone,
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const single = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function ApplicationsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = single(sp.q) ?? "";
  const status = single(sp.status) ?? "";
  const opd = single(sp.opd) ?? "";
  const type = single(sp.type) ?? "";
  const page = Math.max(1, Number(single(sp.page) ?? "1") || 1);
  const scoped = user.role === "OPD" && user.opdId;

  const and: Prisma.ApplicationWhereInput[] = [];
  if (scoped) and.push({ opdId: user.opdId! });
  if (q) and.push({ OR: [{ name: { contains: q } }, { opd: { name: { contains: q } } }, { techStack: { contains: q } }] });
  if (status && APP_STATUS_META[status]) and.push({ status: status as never });
  if (opd) and.push({ opdId: opd });
  if (type) and.push({ type: type as never });
  const where: Prisma.ApplicationWhereInput = and.length ? { AND: and } : {};

  const [total, apps, statusGroups, opds, certCount] = await Promise.all([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: {
        opd: true,
        certificate: true,
        _count: { select: { vulnerabilities: true } },
        vulnerabilities: {
          where: { status: { in: [...OPEN_VULN_STATUSES] } },
          select: { severity: true },
        },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.application.groupBy({ by: ["status"], where: scoped ? { opdId: user.opdId! } : {}, _count: true }),
    prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.certificate.count({ where: { status: "ACTIVE", application: scoped ? { opdId: user.opdId! } : {} } }),
  ]);

  const totalApps = statusGroups.reduce((s, g) => s + g._count, 0);
  const countStatus = (s: string) => statusGroups.find((g) => g.status === s)?._count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const certifiedPct = percent(countStatus("CERTIFIED"), totalApps);
  const filterParams = { q, status, opd, type };

  const summary = [
    { label: "Total aplikasi", value: totalApps, tone: "text-fg", icon: Boxes },
    { label: "Tersertifikasi", value: countStatus("CERTIFIED"), tone: "text-emerald-500", icon: Award },
    { label: "Dalam proses", value: countStatus("SUBMITTED") + countStatus("REVIEW") + countStatus("APPROVED"), tone: "text-indigo-500", icon: CheckCircle2 },
    { label: "Perlu perbaikan", value: countStatus("REVISION") + countStatus("REJECTED"), tone: "text-amber-500", icon: ShieldAlert },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Aplikasi OPD"
        description="Inventaris aplikasi perangkat daerah beserta status keamanan dan sertifikasinya."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Aplikasi OPD" }]}
        actions={
          <>
            <Link href="/reports" className="btn-outline">
              <Download className="h-4 w-4" /> Laporan
            </Link>
            <Link href="/applications/new" className="btn-primary">
              <Plus className="h-4 w-4" /> {scoped ? "Ajukan Aplikasi" : "Tambah Aplikasi"}
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface-2">
              <s.icon className={cn("h-4 w-4", s.tone)} />
            </span>
            <div>
              <p className={cn("text-xl font-bold leading-none", s.tone)}>{s.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari nama aplikasi, OPD, atau teknologi…" className="input pl-9" />
          </div>
          <select name="status" defaultValue={status} className="input lg:w-44">
            <option value="">Semua status</option>
            {Object.entries(APP_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
          <select name="type" defaultValue={type} className="input lg:w-40">
            <option value="">Semua jenis</option>
            {Object.entries(APP_TYPE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
          {!scoped && (
            <select name="opd" defaultValue={opd} className="input lg:w-52">
              <option value="">Semua OPD</option>
              {opds.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className="btn-outline shrink-0">
            <Filter className="h-4 w-4" /> Terapkan
          </button>
          {(q || status || opd || type) && (
            <Link href="/applications" className="btn-ghost shrink-0 text-muted">
              <X className="h-4 w-4" /> Reset
            </Link>
          )}
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs text-muted">
            <span className="font-semibold text-fg">{total}</span> aplikasi terdaftar
          </p>
          <div className="flex items-center gap-3 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {certifiedPct}% tersertifikasi</span>
            <span className="inline-flex items-center gap-1.5"><Award className="h-3 w-3" /> {certCount} sertifikat aktif</span>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Aplikasi</th>
                <th className="hidden md:table-cell">Perangkat Daerah</th>
                <th className="hidden lg:table-cell">Jenis</th>
                <th>Status</th>
                <th className="hidden sm:table-cell">Temuan</th>
                <th className="hidden xl:table-cell">Sertifikat</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((app) => {
                const Icon = typeIcon[app.type] ?? Globe;
                const openCount = app.vulnerabilities.length;
                return (
                  <tr key={app.id}>
                    <td className="max-w-[300px]">
                      <Link href={`/applications/${app.id}`} className="group flex items-center gap-3">
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[10px] font-bold text-white shadow-sm"
                          style={{ background: `linear-gradient(135deg, ${app.opd.color}, ${app.opd.color}99)` }}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-fg group-hover:text-accent">{app.name}</span>
                          <span className="block truncate text-[10px] text-muted">
                            {app.url ? app.url.replace(/^https?:\/\//, "") : app.techStack ?? "—"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="hidden max-w-[200px] md:table-cell">
                      <span className="block truncate text-xs text-fg">{app.opd.name}</span>
                      <span className="block text-[10px] text-muted">Kode {app.opd.code}</span>
                    </td>
                    <td className="hidden lg:table-cell">
                      <span className="chip">{APP_TYPE_META[app.type]?.label ?? app.type}</span>
                    </td>
                    <td>
                      <AppStatusBadge value={app.status} />
                    </td>
                    <td className="hidden sm:table-cell">
                      {openCount > 0 ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-fg">{openCount}</span>
                          <span className="flex gap-0.5">
                            {app.vulnerabilities.slice(0, 4).map((v, i) => (
                              <span key={i} className={cn("h-1.5 w-1.5 rounded-full", SEVERITY_META[v.severity].dot)} />
                            ))}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-500">
                          <CheckCircle2 className="h-3 w-3" /> Bersih
                        </span>
                      )}
                    </td>
                    <td className="hidden xl:table-cell">
                      {app.certificate?.status === "ACTIVE" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <Award className="h-3 w-3" /> Aktif
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted">Belum ada</span>
                      )}
                    </td>
                    <td className="text-right">
                      <Link href={`/applications/${app.id}`} className="inline-flex rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent" title="Detail">
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {apps.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={Boxes}
                      title="Belum ada aplikasi"
                      description="Ajukan aplikasi perangkat daerah Anda untuk dilakukan asesmen keamanan."
                      action={
                        <Link href="/applications/new" className="btn-primary btn-sm">
                          <Plus className="h-3.5 w-3.5" /> Ajukan Aplikasi
                        </Link>
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line">
          <Pagination page={page} totalPages={totalPages} basePath="/applications" params={filterParams} />
        </div>
      </div>
    </div>
  );
}