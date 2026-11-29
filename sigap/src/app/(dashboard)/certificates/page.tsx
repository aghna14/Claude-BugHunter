import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Plus,
  Search,
  ShieldCheck,
  Timer,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { daysUntil, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 9;

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : "1") || 1);
  const scoped = user.role === "OPD" && user.opdId;

  const where = {
    ...(scoped ? { application: { opdId: user.opdId! } } : {}),
    ...(q ? { OR: [{ code: { contains: q } }, { application: { name: { contains: q } } }] } : {}),
    ...(status ? { status: status as never } : {}),
  };

  const [total, certs, active, expiring, revoked, expired] = await Promise.all([
    prisma.certificate.count({ where }),
    prisma.certificate.findMany({
      where,
      include: { application: { include: { opd: true } } },
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.certificate.count({ where: { status: "ACTIVE", ...(scoped ? { application: { opdId: user.opdId! } } : {}) } }),
    prisma.certificate.count({
      where: {
        status: "ACTIVE",
        expiresAt: { lte: new Date(Date.now() + 45 * 86400000) },
        ...(scoped ? { application: { opdId: user.opdId! } } : {}),
      },
    }),
    prisma.certificate.count({ where: { status: "REVOKED", ...(scoped ? { application: { opdId: user.opdId! } } : {}) } }),
    prisma.certificate.count({ where: { status: "EXPIRED", ...(scoped ? { application: { opdId: user.opdId! } } : {}) } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const stats = [
    { label: "Sertifikat aktif", value: active, icon: ShieldCheck, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Segera kedaluwarsa", value: expiring, icon: Timer, tone: "text-amber-500", bg: "bg-amber-500/10" },
    { label: "Kedaluwarsa", value: expired, icon: XCircle, tone: "text-slate-500", bg: "bg-slate-500/10" },
    { label: "Dicabut", value: revoked, icon: XCircle, tone: "text-rose-500", bg: "bg-rose-500/10" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sertifikat & Watermark"
        description="Sertifikat keamanan resmi beserta watermark yang dapat dipasang di website perangkat daerah."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Sertifikat" }]}
        actions={
          <Link href="/applications?status=APPROVED" className="btn-primary">
            <Plus className="h-4 w-4" /> Terbitkan Sertifikat
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className={cn("grid h-9 w-9 place-items-center rounded-lg", s.bg)}><s.icon className={cn("h-4 w-4", s.tone)} /></span>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari kode sertifikat atau nama aplikasi…" className="input pl-9" />
          </div>
          <select name="status" defaultValue={status} className="input sm:w-48">
            <option value="">Semua status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="EXPIRED">Kedaluwarsa</option>
            <option value="REVOKED">Dicabut</option>
          </select>
          <button type="submit" className="btn-outline">Terapkan</button>
        </form>
      </div>

      {certs.length === 0 ? (
        <div className="card">
          <EmptyState icon={Award} title="Belum ada sertifikat" description="Sertifikat akan muncul setelah aplikasi lulus asesmen dan disetujui." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {certs.map((cert) => {
            const days = daysUntil(cert.expiresAt);
            const activeCert = cert.status === "ACTIVE" && days >= 0;
            return (
              <div key={cert.id} className="card-hover group overflow-hidden">
                <div className="relative bg-[#070911] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/watermark/${cert.code}?format=svg`}
                    alt={`Watermark ${cert.code}`}
                    loading="lazy"
                    className="w-full rounded-lg"
                  />
                  <span
                    className={cn(
                      "absolute right-5 top-5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                      activeCert ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300",
                    )}
                  >
                    {activeCert ? "Aktif" : cert.status === "REVOKED" ? "Dicabut" : "Kedaluwarsa"}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/certificates/${cert.id}`} className="block truncate text-sm font-semibold group-hover:text-accent">
                        {cert.application.name}
                      </Link>
                      <p className="truncate text-[11px] text-muted">{cert.application.opd.name}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[9px] text-muted">{cert.code}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[10px] text-muted">
                    <span className="flex items-center gap-1"><Timer className="h-3 w-3" /> {days >= 0 ? `${days} hari lagi` : "Kedaluwarsa"}</span>
                    <span>{formatDate(cert.issuedAt, "d MMM yyyy")}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Link href={`/certificates/${cert.id}`} className="btn-outline btn-sm flex-1">
                      Detail
                    </Link>
                    <a href={`/api/watermark/${cert.code}?format=png&download=1`} className="btn-outline btn-sm" title="Unduh watermark">
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    <Link href={`/verify/${cert.code}`} target="_blank" className="btn-outline btn-sm" title="Verifikasi publik">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card overflow-hidden">
        <Pagination page={page} totalPages={totalPages} basePath="/certificates" params={{ q, status }} />
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-[11px] text-muted">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
        Setiap watermark memuat QR yang mengarah ke halaman verifikasi publik. Masyarakat dapat memindai QR untuk memastikan
        keaslian sertifikat dan status aplikasi.
      </div>
    </div>
  );
}