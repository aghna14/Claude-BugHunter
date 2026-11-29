import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ArrowRight, CalendarDays, Plus, ScanSearch, Search, ShieldCheck, Timer, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser, isStaff } from "@/lib/auth";
import { ASSESSMENT_STATUS_META, ASSESSMENT_TYPE_META, SEVERITY_META, OPEN_VULN_STATUSES } from "@/lib/constants";
import { cn, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { AssessmentStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { Modal } from "@/components/modal";
import { Pagination } from "@/components/pagination";
import { createAssessment } from "@/app/actions/assessments";

const PAGE_SIZE = 9;

export default async function AssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : "1") || 1);
  const scoped = user.role === "OPD" && user.opdId;
  const staff = isStaff(user.role);

  const and: Prisma.AssessmentWhereInput[] = [];
  if (scoped) and.push({ application: { opdId: user.opdId! } });
  if (q) and.push({ OR: [{ title: { contains: q } }, { code: { contains: q } }, { application: { name: { contains: q } } }] });
  if (status && ASSESSMENT_STATUS_META[status]) and.push({ status: status as never });
  if (type && ASSESSMENT_TYPE_META[type]) and.push({ type: type as never });
  const where: Prisma.AssessmentWhereInput = and.length ? { AND: and } : {};

  const [total, assessments, statusGroups, apps, assessors] = await Promise.all([
    prisma.assessment.count({ where }),
    prisma.assessment.findMany({
      where,
      include: {
        application: { include: { opd: true } },
        assessor: true,
        _count: { select: { vulnerabilities: true } },
        vulnerabilities: { select: { severity: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.assessment.groupBy({ by: ["status"], where: scoped ? { application: { opdId: user.opdId! } } : {}, _count: true }),
    prisma.application.findMany({ where: scoped ? { opdId: user.opdId! } : {}, include: { opd: true }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { role: { in: ["AUDITOR", "ADMIN", "SUPER_ADMIN"] }, isActive: true }, select: { id: true, name: true } }),
  ]);

  const countStatus = (s: string) => statusGroups.find((g) => g.status === s)?._count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const avgRisk = assessments.filter((a) => a.riskScore != null);
  const avg = avgRisk.length ? Math.round(avgRisk.reduce((s, a) => s + (a.riskScore ?? 0), 0) / avgRisk.length) : 0;

  const stats = [
    { label: "Total asesmen", value: total, icon: ScanSearch, tone: "text-indigo-500" },
    { label: "Berlangsung", value: countStatus("ONGOING"), icon: Timer, tone: "text-amber-500" },
    { label: "Selesai", value: countStatus("COMPLETED"), icon: ShieldCheck, tone: "text-emerald-500" },
    { label: "Rata-rata skor risiko", value: avg, icon: Users, tone: "text-rose-500" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Asesmen Keamanan"
        description="Jadwal dan hasil pengujian keamanan aplikasi perangkat daerah."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Asesmen" }]}
        actions={
          staff ? (
            <Modal
              title="Jadwalkan asesmen baru"
              description="Mulai pengujian keamanan untuk aplikasi OPD."
              width="max-w-xl"
              trigger={
                <button className="btn-primary">
                  <Plus className="h-4 w-4" /> Asesmen Baru
                </button>
              }
            >
              <form action={createAssessment} className="space-y-4">
                <div>
                  <label className="label">Aplikasi *</label>
                  <select name="applicationId" required className="input" defaultValue="">
                    <option value="" disabled>Pilih aplikasi…</option>
                    {apps.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} — {a.opd.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Jenis asesmen *</label>
                    <select name="type" className="input" defaultValue="PENTEST">
                      {Object.entries(ASSESSMENT_TYPE_META).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">Asesor</label>
                    <select name="assessorId" className="input" defaultValue={user.id}>
                      {assessors.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Judul asesmen (opsional)</label>
                  <input name="title" className="input" placeholder="Asesmen Keamanan Aplikasi…" />
                </div>
                <div>
                  <label className="label">Ruang lingkup</label>
                  <textarea name="scope" rows={3} className="input resize-none" placeholder="Cakupan pengujian: autentikasi, otorisasi, validasi input…" />
                </div>
                <div className="flex justify-end border-t border-line pt-4">
                  <button type="submit" className="btn-primary">
                    <Plus className="h-4 w-4" /> Mulai Asesmen
                  </button>
                </div>
              </form>
            </Modal>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface-2"><s.icon className={cn("h-4 w-4", s.tone)} /></span>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari kode asesmen, judul, atau aplikasi…" className="input pl-9" />
          </div>
          <select name="status" defaultValue={status} className="input lg:w-44">
            <option value="">Semua status</option>
            {Object.entries(ASSESSMENT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select name="type" defaultValue={type} className="input lg:w-56">
            <option value="">Semua jenis</option>
            {Object.entries(ASSESSMENT_TYPE_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <button type="submit" className="btn-outline">Terapkan</button>
        </form>
      </div>

      {assessments.length === 0 ? (
        <div className="card">
          <EmptyState icon={ScanSearch} title="Belum ada asesmen" description="Jadwalkan asesmen keamanan untuk aplikasi OPD." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {assessments.map((a) => {
            const open = a.vulnerabilities.filter((v) => (OPEN_VULN_STATUSES as readonly string[]).includes(v.status));
            const score = a.riskScore ?? 0;
            const scoreColor = score < 30 ? "#10b981" : score < 60 ? "#f59e0b" : "#f43f5e";
            return (
              <Link key={a.id} href={`/assessments/${a.id}`} className="card-hover group flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] text-muted">{a.code}</span>
                  <AssessmentStatusBadge value={a.status} />
                </div>
                <h3 className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-accent">{a.title}</h3>
                <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-muted">
                  {a.application.name} · {a.application.opd.name}
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <div
                    className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full"
                    style={{ background: `conic-gradient(${scoreColor} ${score}%, var(--line) 0)` }}
                  >
                    <div className="grid h-11 w-11 place-items-center rounded-full bg-card">
                      <span className="text-sm font-bold">{a.riskScore ?? "—"}</span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[10px] text-muted">
                      <span>Skor risiko</span>
                      <span className="font-semibold text-fg">{a.riskScore != null ? (score < 30 ? "Rendah" : score < 60 ? "Sedang" : "Tinggi") : "Belum dinilai"}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((s) => {
                        const c = open.filter((v) => v.severity === s).length;
                        return c > 0 ? (
                          <span key={s} className="inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold">
                            <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY_META[s].dot)} /> {c}
                          </span>
                        ) : null;
                      })}
                      {open.length === 0 && <span className="text-[10px] text-emerald-500">Tidak ada temuan aktif</span>}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[10px] text-muted">
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {a.assessor?.name ?? "—"}</span>
                  <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatDate(a.startedAt, "d MMM")}</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="card overflow-hidden">
        <Pagination page={page} totalPages={totalPages} basePath="/assessments" params={{ q, status, type }} />
      </div>
    </div>
  );
}