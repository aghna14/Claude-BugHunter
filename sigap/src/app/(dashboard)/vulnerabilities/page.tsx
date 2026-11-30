import Link from "next/link";
import { Prisma } from "@prisma/client";
import {
  Activity,
  ArrowRight,
  Download,
  Filter,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser, isStaff } from "@/lib/auth";
import { OPEN_VULN_STATUSES, OWASP_CATEGORIES, SEVERITIES, SEVERITY_META, VULN_STATUS_META } from "@/lib/constants";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { SeverityBadge, VulnSourceBadge, VulnStatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/empty-state";
import { Modal } from "@/components/modal";
import { createVulnerability } from "@/app/actions/vulnerabilities";

const PAGE_SIZE = 12;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export default async function VulnerabilitiesPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = single(sp.q) ?? "";
  const severity = single(sp.severity) ?? "";
  const status = single(sp.status) ?? "";
  const opd = single(sp.opd) ?? "";
  const page = Math.max(1, Number(single(sp.page) ?? "1") || 1);
  const scoped = user.role === "OPD" && user.opdId;

  const and: Prisma.VulnerabilityWhereInput[] = [];
  if (scoped) and.push({ application: { opdId: user.opdId! } });
  if (q) {
    and.push({
      OR: [
        { title: { contains: q } },
        { code: { contains: q } },
        { surface: { contains: q } },
        { category: { contains: q } },
        { application: { name: { contains: q } } },
      ],
    });
  }
  if (severity && SEVERITIES.includes(severity as never)) and.push({ severity: severity as never });
  if (status === "open") and.push({ status: { in: [...OPEN_VULN_STATUSES] } });
  else if (status && VULN_STATUS_META[status]) and.push({ status: status as never });
  if (opd) and.push({ application: { opdId: opd } });
  const where: Prisma.VulnerabilityWhereInput = and.length ? { AND: and } : {};

  const [total, vulns, severityGroups, opds, apps] = await Promise.all([
    prisma.vulnerability.count({ where }),
    prisma.vulnerability.findMany({
      where,
      include: { application: { include: { opd: true } }, externalScan: { select: { tool: true } } },
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.vulnerability.groupBy({
      by: ["severity"],
      where: { status: { in: [...OPEN_VULN_STATUSES] }, application: scoped ? { opdId: user.opdId! } : {} },
      _count: true,
    }),
    prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.application.findMany({
      where: scoped ? { opdId: user.opdId! } : {},
      include: { opd: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sevCount = (s: string) => severityGroups.find((g) => g.severity === s)?._count ?? 0;
  const openCount = severityGroups.reduce((sum, g) => sum + g._count, 0);
  const canCreate = isStaff(user.role);

  const filterParams = { q, severity, status, opd };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kerentanan"
        description={`${openCount} temuan aktif dari ${total} temuan yang tercatat. Kelola, prioritaskan, dan verifikasi perbaikan.`}
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Kerentanan" }]}
        actions={
          <>
            <Link
              href={`/api/reports/vulnerabilities?${new URLSearchParams(Object.entries(filterParams).filter(([, v]) => v) as [string, string][]).toString()}`}
              target="_blank"
              className="btn-outline"
            >
              <Download className="h-4 w-4" /> Ekspor PDF
            </Link>
            {canCreate && (
              <Modal
                title="Catat temuan baru"
                description="Dokumentasikan temuan keamanan hasil asesmen manual."
                width="max-w-2xl"
                trigger={
                  <button className="btn-primary">
                    <Plus className="h-4 w-4" /> Temuan Baru
                  </button>
                }
              >
                <form action={createVulnerability} className="space-y-4">
                  <div>
                    <label className="label">Aplikasi *</label>
                    <select name="applicationId" required className="input" defaultValue="">
                      <option value="" disabled>
                        Pilih aplikasi…
                      </option>
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} — {a.opd.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">Judul temuan *</label>
                    <input name="title" required className="input" placeholder="Contoh: SQL Injection pada parameter login" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label">Kategori OWASP</label>
                      <select name="category" className="input" defaultValue={OWASP_CATEGORIES[2]}>
                        {OWASP_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Severity *</label>
                      <select name="severity" className="input" defaultValue="MEDIUM">
                        {SEVERITIES.map((s) => (
                          <option key={s} value={s}>
                            {SEVERITY_META[s].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">CVSS (0–10)</label>
                      <input name="cvss" type="number" step="0.1" min="0" max="10" className="input" placeholder="7.5" />
                    </div>
                    <div>
                      <label className="label">Surface / Endpoint</label>
                      <input name="surface" className="input" placeholder="/api/v1/login" />
                    </div>
                  </div>
                  <div>
                    <label className="label">Deskripsi</label>
                    <textarea name="description" rows={3} className="input resize-none" placeholder="Jelaskan detail teknis temuan…" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label">Dampak</label>
                      <textarea name="impact" rows={2} className="input resize-none" placeholder="Dampak bisnis/teknis…" />
                    </div>
                    <div>
                      <label className="label">Rekomendasi</label>
                      <textarea name="remediation" rows={2} className="input resize-none" placeholder="Langkah perbaikan…" />
                    </div>
                  </div>
                  <div>
                    <label className="label">Tag</label>
                    <input name="tags" className="input" placeholder="Injection, API, Web" />
                  </div>
                  <div className="flex justify-end gap-2 border-t border-line pt-4">
                    <button type="submit" className="btn-primary">
                      <Plus className="h-4 w-4" /> Simpan Temuan
                    </button>
                  </div>
                </form>
              </Modal>
            )}
          </>
        }
      />

      {/* Severity summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {SEVERITIES.map((s) => {
          const meta = SEVERITY_META[s];
          const active = severity === s;
          return (
            <Link
              key={s}
              href={`/vulnerabilities?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(active ? {} : { severity: s }) }).toString()}`}
              className={cn(
                "group flex items-center gap-2.5 rounded-xl border bg-card px-3.5 py-3 transition-all",
                active ? "border-accent/50 ring-1 ring-accent/20" : "border-line hover:border-accent/30",
              )}
            >
              <span className={cn("h-8 w-1 rounded-full", meta.dot)} />
              <div>
                <p className="text-lg font-bold leading-none">{sevCount(s)}</p>
                <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted">{meta.label}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Filters */}
      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari judul, kode, endpoint, atau aplikasi…" className="input pl-9" />
          </div>
          <select name="severity" defaultValue={severity} className="input lg:w-40">
            <option value="">Semua severity</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {SEVERITY_META[s].label}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status} className="input lg:w-44">
            <option value="">Semua status</option>
            <option value="open">Terbuka (aktif)</option>
            {Object.entries(VULN_STATUS_META).map(([key, meta]) => (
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
          {(q || severity || status || opd) && (
            <Link href="/vulnerabilities" className="btn-ghost shrink-0 text-muted">
              <X className="h-4 w-4" /> Reset
            </Link>
          )}
        </form>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs text-muted">
            Menampilkan <span className="font-semibold text-fg">{vulns.length}</span> dari{" "}
            <span className="font-semibold text-fg">{total}</span> temuan
          </p>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted">
            <Activity className="h-3 w-3" /> Diurutkan berdasarkan tanggal publikasi
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-24">Severity</th>
                <th>Temuan</th>
                <th className="hidden md:table-cell">Aplikasi</th>
                <th className="hidden xl:table-cell">Surface</th>
                <th>Status</th>
                <th className="hidden lg:table-cell">SLA</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {vulns.map((v) => {
                const days = daysUntil(v.dueDate);
                const isOpen = (OPEN_VULN_STATUSES as readonly string[]).includes(v.status);
                return (
                  <tr key={v.id}>
                    <td>
                      <SeverityBadge value={v.severity} />
                    </td>
                    <td className="max-w-[340px]">
                      <Link href={`/vulnerabilities/${v.id}`} className="group block">
                        <span className="block truncate text-[13px] font-medium text-fg group-hover:text-accent">{v.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted">
                          {v.code}
                          {v.source !== "MANUAL" && (
                            <VulnSourceBadge value={v.source} tool={v.externalScan?.tool ?? null} className="text-[9px]" />
                          )}
                          <span className="font-sans text-muted/50">·</span>
                          <span className="truncate font-sans">{v.category.replace(/^A\d+:\d+\s*/, "")}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="hidden max-w-[190px] md:table-cell">
                      <Link href={`/applications/${v.applicationId}`} className="block truncate text-xs font-medium text-fg hover:text-accent">
                        {v.application.name}
                      </Link>
                      <span className="block truncate text-[10px] text-muted">{v.application.opd.name}</span>
                    </td>
                    <td className="hidden max-w-[170px] xl:table-cell">
                      <span className="block truncate font-mono text-[10px] text-muted">{v.surface ?? "—"}</span>
                    </td>
                    <td>
                      <VulnStatusBadge value={v.status} />
                    </td>
                    <td className="hidden lg:table-cell">
                      {isOpen ? (
                        <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold", days < 0 ? "bg-rose-500/10 text-rose-500" : days <= 7 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-surface-2 text-muted")}>
                          {days < 0 ? `Lewat ${Math.abs(days)} hari` : `${days} hari lagi`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-500">
                          <ShieldCheck className="h-3 w-3" /> Selesai
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/vulnerabilities/${v.id}`} className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent" title="Lihat detail">
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                        <a href={`/api/reports/vulnerability/${v.id}`} target="_blank" className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent" title="Unduh PDF">
                          <Download className="h-4 w-4" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {vulns.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={ShieldCheck}
                      title="Tidak ada kerentanan"
                      description="Belum ada temuan yang cocok dengan filter Anda."
                      action={
                        <Link href="/vulnerabilities" className="btn-outline btn-sm">
                          Reset filter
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
          <Pagination page={page} totalPages={totalPages} basePath="/vulnerabilities" params={filterParams} />
        </div>
      </div>

      {!canCreate && (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3 text-xs text-muted">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          Anda dapat memantau temuan dan memperbarui status perbaikan. Hubungi auditor Diskominfo untuk mencatat temuan baru.
        </div>
      )}
    </div>
  );
}