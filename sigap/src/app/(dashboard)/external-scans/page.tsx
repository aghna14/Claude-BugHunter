import Link from "next/link";
import { Prisma } from "@prisma/client";
import {
  Building2,
  CalendarDays,
  Download,
  ExternalLink,
  FileText,
  Filter,
  Paperclip,
  Pencil,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canManage, isStaff, requireUser } from "@/lib/auth";
import { EXTERNAL_SCAN_TOOL_META, SEVERITY_META } from "@/lib/constants";
import { cn, formatDate, fromNow } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ExternalScanForm } from "@/components/external-scan-form";
import { ExternalScanEditForm } from "@/components/external-scan-edit-form";
import { deleteExternalScan } from "@/app/actions/external-scans";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const SEV_ORDER = ["criticalCount", "highCount", "mediumCount", "lowCount", "infoCount"] as const;
const SEV_META = {
  criticalCount: SEVERITY_META.CRITICAL,
  highCount: SEVERITY_META.HIGH,
  mediumCount: SEVERITY_META.MEDIUM,
  lowCount: SEVERITY_META.LOW,
  infoCount: SEVERITY_META.INFO,
} as const;

export default async function ExternalScansPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = single(sp.q)?.trim() ?? "";
  const tool = single(sp.tool) ?? "";
  const appId = single(sp.app) ?? "";
  const staff = isStaff(user.role);
  const admin = canManage(user.role);

  // An OPD operator only ever sees uploads attached to their own applications.
  const opdScope: Prisma.ApplicationWhereInput = user.role === "OPD" && user.opdId ? { opdId: user.opdId } : {};
  const appScope: Prisma.ExternalScanWhereInput = { application: opdScope };

  const where: Prisma.ExternalScanWhereInput = { ...appScope };
  if (appId) where.applicationId = appId;
  if (tool) where.tool = tool;
  if (q) {
    where.AND = [
      {
        OR: [
          { title: { contains: q } },
          { code: { contains: q } },
          { fileName: { contains: q } },
          { application: { name: { contains: q } } },
        ],
      },
    ];
  }

  const [scans, apps] = await Promise.all([
    prisma.externalScan.findMany({
      where,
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
        mimeType: true,
        fileSize: true,
        createdAt: true,
        application: { select: { id: true, name: true, opd: { select: { name: true } } } },
        uploadedBy: { select: { name: true } },
        _count: { select: { vulnerabilities: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.application.findMany({
      where: opdScope,
      select: { id: true, name: true, opd: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  const totals = scans.reduce(
    (acc, s) => {
      acc.findings += s.findingsCount;
      acc.critical += s.criticalCount;
      acc.high += s.highCount;
      return acc;
    },
    { findings: 0, critical: 0, high: 0 },
  );

  const appOptions = apps.map((a) => ({ id: a.id, name: a.name, opdName: a.opd.name }));
  const activeFilters = Boolean(q || tool || appId);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pemindaian Eksternal"
        description="Unggah dan kelola hasil pemindaian dari alat pihak ketiga. Hasilnya ikut dilampirkan pada laporan PDF aplikasi."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Pemindaian Eksternal" }]}
        actions={
          staff ? (
            <ExternalScanForm
              apps={appOptions}
              trigger={
                <button className="btn-primary btn-sm">
                  <Upload className="h-4 w-4" /> Unggah Hasil Pemindaian
                </button>
              }
            />
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Hasil terunggah", value: scans.length, icon: Paperclip, tone: "text-indigo-500", bg: "bg-indigo-500/10" },
          { label: "Total temuan", value: totals.findings, icon: ShieldAlert, tone: "text-slate-500", bg: "bg-slate-500/10" },
          { label: "Kritis", value: totals.critical, icon: ShieldAlert, tone: "text-rose-500", bg: "bg-rose-500/10" },
          { label: "Tinggi", value: totals.high, icon: ShieldAlert, tone: "text-orange-500", bg: "bg-orange-500/10" },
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

      <div className="card p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className="label">Cari</label>
            <input name="q" defaultValue={q} className="input" placeholder="Judul, kode, nama berkas, atau aplikasi" />
          </div>
          <div>
            <label className="label">Aplikasi</label>
            <select name="app" defaultValue={appId} className="input">
              <option value="">Semua aplikasi</option>
              {appOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.opdName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Alat pemindai</label>
            <select name="tool" defaultValue={tool} className="input">
              <option value="">Semua alat</option>
              {Object.entries(EXTERNAL_SCAN_TOOL_META).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2 lg:col-span-4">
            <button type="submit" className="btn-outline btn-sm">
              <Filter className="h-3.5 w-3.5" /> Terapkan filter
            </button>
            {activeFilters && (
              <Link href="/external-scans" className="btn-ghost btn-sm">
                Reset
              </Link>
            )}
            <span className="ml-auto text-[11px] text-muted">
              {scans.length} hasil{activeFilters ? " (terfilter)" : ""}
            </span>
          </div>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Hasil pemindaian pihak ketiga</h2>
            <p className="text-xs text-muted">Berkas asli tersimpan dan dapat diunduh kapan saja.</p>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-muted">{scans.length} berkas</span>
        </div>

        {scans.length === 0 ? (
          <EmptyState
            icon={Paperclip}
            title="Belum ada hasil pemindaian eksternal"
            description={
              activeFilters
                ? "Tidak ada hasil yang cocok dengan filter. Coba ubah atau reset filter."
                : "Unggah laporan Acunetix, Nessus, Burp, ZAP, atau alat lain agar tercatat dan masuk ke laporan PDF."
            }
            action={
              staff && !activeFilters ? (
                <ExternalScanForm
                  apps={appOptions}
                  trigger={
                    <button className="btn-primary btn-sm">
                      <Upload className="h-4 w-4" /> Unggah hasil pertama
                    </button>
                  }
                />
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {scans.map((scan) => {
              const toolMeta = EXTERNAL_SCAN_TOOL_META[scan.tool];
              const editData = {
                id: scan.id,
                title: scan.title,
                tool: scan.tool,
                scanDate: scan.scanDate ? scan.scanDate.toISOString().slice(0, 10) : null,
                criticalCount: scan.criticalCount,
                highCount: scan.highCount,
                mediumCount: scan.mediumCount,
                lowCount: scan.lowCount,
                infoCount: scan.infoCount,
                riskScore: scan.riskScore,
                notes: scan.notes,
                importedCount: scan._count.vulnerabilities,
              };
              return (
                <div key={scan.id} className="p-4 transition-colors hover:bg-surface-2/40">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip">
                          <FileText className="h-3 w-3" /> {toolMeta?.label ?? scan.tool}
                        </span>
                        <span className="font-mono text-[10px] text-muted">{scan.code}</span>
                        {scan.riskScore != null && <span className="chip text-[10px]">Risiko {scan.riskScore}</span>}
                      </div>
                      <p className="mt-1.5 truncate text-[13px] font-semibold text-fg">{scan.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <Link
                          href={`/applications/${scan.application.id}?tab=pemindaian`}
                          className="flex items-center gap-1 hover:text-accent"
                        >
                          <Building2 className="h-3 w-3" /> {scan.application.name}
                          <span className="text-muted/60">· {scan.application.opd.name}</span>
                        </Link>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" /> Scan {formatDate(scan.scanDate, "d MMM yyyy")}
                        </span>
                        <span>Diunggah {fromNow(scan.createdAt)}</span>
                        {scan.uploadedBy?.name && <span>oleh {scan.uploadedBy.name}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {SEV_ORDER.map((key) => {
                        const value = scan[key];
                        if (!value) return null;
                        return (
                          <span
                            key={key}
                            className={cn("badge text-[10px]", SEV_META[key].className)}
                            title={SEV_META[key].label}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", SEV_META[key].dot)} />
                            {value} {SEV_META[key].short}
                          </span>
                        );
                      })}
                      {scan.findingsCount === 0 && <span className="chip text-[10px]">0 temuan</span>}
                    </div>
                  </div>

                  {scan.notes && <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-muted">{scan.notes}</p>}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/60 pt-2.5">
                    <a
                      href={`/api/external-scans/${scan.id}/file`}
                      className="btn-outline btn-sm"
                      title={`Unduh ${scan.fileName}`}
                    >
                      <Download className="h-3.5 w-3.5" /> Unduh
                    </a>
                    {scan._count.vulnerabilities > 0 && (
                      <Link
                        href={`/applications/${scan.application.id}?tab=temuan`}
                        className="chip text-[10px] hover:text-accent"
                        title="Temuan impor yang dapat ditriase"
                      >
                        <ShieldAlert className="h-3 w-3" /> {scan._count.vulnerabilities} di daftar kerentanan
                      </Link>
                    )}
                    <Link
                      href={`/api/reports/application/${scan.application.id}`}
                      target="_blank"
                      className="btn-ghost btn-sm"
                      title="Buka laporan PDF aplikasi (berisi lampiran hasil pemindaian)"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Laporan PDF
                    </Link>
                    <span className="text-[10.5px] text-muted">
                      {scan.fileName} · {formatBytes(scan.fileSize)}
                    </span>
                    <div className="ml-auto flex items-center gap-1">
                      {staff && (
                        <ExternalScanEditForm
                          scan={editData}
                          trigger={
                            <button className="btn-ghost btn-sm" title="Ubah metadata">
                              <Pencil className="h-3.5 w-3.5" /> Ubah
                            </button>
                          }
                        />
                      )}
                      {admin && (
                        <form action={deleteExternalScan}>
                          <input type="hidden" name="id" value={scan.id} />
                          <input type="hidden" name="back" value="/external-scans" />
                          <ConfirmSubmit
                            message={`Hapus hasil pemindaian ${scan.code}? Berkas akan dihapus permanen.`}
                            className="btn-ghost btn-sm text-rose-500 hover:text-rose-600"
                            title="Hapus hasil pemindaian"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus
                          </ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-[11px] text-muted">
        <span className="flex items-center gap-2">
          <Paperclip className="h-3.5 w-3.5" /> Berkas PDF digabungkan otomatis ke laporan PDF aplikasi.
        </span>
        <span className="flex items-center gap-2">
          <Building2 className="h-3.5 w-3.5" /> {user.opd?.name ?? "Diskominfo Kabupaten Ciamis"}
        </span>
      </div>
    </div>
  );
}