import Link from "next/link";
import {
  ArrowRight,
  Award,
  Boxes,
  Building2,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { OPEN_VULN_STATUSES } from "@/lib/constants";
import { cn, initials, percent } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Modal } from "@/components/modal";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { createOpd, updateOpd, deleteOpd } from "@/app/actions/opds";
import { redirect } from "next/navigation";

const COLORS = ["#6366f1", "#8b5cf6", "#d946ef", "#ec4899", "#f43f5e", "#f97316", "#eab308", "#10b981", "#14b8a6", "#0ea5e9", "#3b82f6", "#64748b"];

function OpdForm({ opd }: { opd?: { id: string; name: string; code: string; head: string | null; email: string | null; phone: string | null; website: string | null; address: string | null; color: string } }) {
  return (
    <form action={opd ? updateOpd : createOpd} className="space-y-3">
      {opd && <input type="hidden" name="id" value={opd.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Nama perangkat daerah *</label>
          <input name="name" required defaultValue={opd?.name} className="input" placeholder="Dinas Komunikasi dan Informatika" />
        </div>
        <div>
          <label className="label">Kode *</label>
          <input name="code" required defaultValue={opd?.code} className="input uppercase" placeholder="DISKOMINFO" />
        </div>
        <div>
          <label className="label">Nama kepala</label>
          <input name="head" defaultValue={opd?.head ?? ""} className="input" placeholder="Nama kepala dinas" />
        </div>
        <div>
          <label className="label">Email</label>
          <input name="email" type="email" defaultValue={opd?.email ?? ""} className="input" placeholder="opd@ciamiskab.go.id" />
        </div>
        <div>
          <label className="label">Telepon</label>
          <input name="phone" defaultValue={opd?.phone ?? ""} className="input" placeholder="0265-xxxxxx" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Website</label>
          <input name="website" defaultValue={opd?.website ?? ""} className="input" placeholder="https://opd.ciamiskab.go.id" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Alamat</label>
          <textarea name="address" rows={2} defaultValue={opd?.address ?? ""} className="input resize-none" placeholder="Alamat kantor" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Warna identitas</label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="color" value={c} defaultChecked={(opd?.color ?? COLORS[0]) === c} className="peer sr-only" />
                <span
                  className="grid h-8 w-8 place-items-center rounded-lg ring-offset-2 ring-offset-card transition-all peer-checked:ring-2 peer-checked:ring-fg/40"
                  style={{ background: c }}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-end border-t border-line pt-4">
        <button type="submit" className="btn-primary">
          {opd ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {opd ? "Simpan Perubahan" : "Tambah Perangkat Daerah"}
        </button>
      </div>
    </form>
  );
}

export default async function OpdsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (user.role === "OPD") redirect("/");

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const admin = canManage(user.role);

  const where: Prisma.OpdWhereInput = q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }, { head: { contains: q } }] } : {};

  const [opds, totalOpds, totalApps, activeCerts, openVulns] = await Promise.all([
    prisma.opd.findMany({
      where,
      include: {
        _count: { select: { applications: true, users: true } },
        applications: {
          select: {
            status: true,
            certificate: { select: { status: true } },
            _count: { select: { vulnerabilities: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.opd.count(),
    prisma.application.count(),
    prisma.certificate.count({ where: { status: "ACTIVE" } }),
    prisma.vulnerability.count({ where: { status: { in: [...OPEN_VULN_STATUSES] } } }),
  ]);

  const stats = [
    { label: "Perangkat daerah", value: totalOpds, icon: Building2, tone: "text-indigo-500", bg: "bg-indigo-500/10" },
    { label: "Aplikasi terdaftar", value: totalApps, icon: Boxes, tone: "text-sky-500", bg: "bg-sky-500/10" },
    { label: "Sertifikat aktif", value: activeCerts, icon: Award, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Temuan terbuka", value: openVulns, icon: ShieldAlert, tone: "text-rose-500", bg: "bg-rose-500/10" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Perangkat Daerah"
        description="Daftar instansi pemerintah daerah beserta portofolio aplikasi dan status keamanannya."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Perangkat Daerah" }]}
        actions={
          admin ? (
            <Modal
              title="Tambah perangkat daerah"
              description="Daftarkan instansi baru pada sistem LINMAS."
              width="max-w-xl"
              trigger={
                <button className="btn-primary">
                  <Plus className="h-4 w-4" /> Tambah OPD
                </button>
              }
            >
              <OpdForm />
            </Modal>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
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

      <div className="card p-3.5">
        <form method="get" className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari nama, kode, atau kepala perangkat daerah..." className="input pl-9" />
          </div>
          <button type="submit" className="btn-outline">
            Cari
          </button>
          {q && (
            <Link href="/opds" className="btn-ghost text-muted">
              Reset
            </Link>
          )}
        </form>
      </div>

      {opds.length === 0 ? (
        <div className="card">
          <EmptyState icon={Building2} title="Tidak ada perangkat daerah" description="Belum ada data yang cocok dengan pencarian Anda." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {opds.map((opd) => {
            const certified = opd.applications.filter((a) => a.certificate?.status === "ACTIVE").length;
            const open = opd.applications.reduce((sum, a) => sum + a._count.vulnerabilities, 0);
            const covered = percent(certified, opd.applications.length);
            return (
              <div key={opd.id} className="card-hover group flex flex-col overflow-hidden">
                <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${opd.color}, ${opd.color}55)` }} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${opd.color}, ${opd.color}aa)` }}
                    >
                      {initials(opd.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold">{opd.name}</h3>
                      <p className="mt-0.5 font-mono text-[10px] text-muted">{opd.code}</p>
                    </div>
                    {admin && (
                      <Modal
                        title="Ubah perangkat daerah"
                        description={opd.name}
                        width="max-w-xl"
                        trigger={
                          <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent" title="Ubah">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <OpdForm opd={opd} />
                      </Modal>
                    )}
                  </div>

                  <p className="mt-2.5 flex items-center gap-1.5 truncate text-[11px] text-muted">
                    <UserRound className="h-3 w-3 shrink-0" /> {opd.head ?? "Kepala belum diisi"}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface-2/40 p-3 text-center">
                    <div>
                      <p className="text-base font-bold leading-none">{opd._count.applications}</p>
                      <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">Aplikasi</p>
                    </div>
                    <div>
                      <p className="text-base font-bold leading-none text-emerald-500">{certified}</p>
                      <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">Sertifikat</p>
                    </div>
                    <div>
                      <p className="text-base font-bold leading-none text-rose-500">{open}</p>
                      <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">Temuan</p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="text-muted">Cakupan sertifikasi</span>
                      <span className="font-semibold text-fg">{covered}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${covered}%` }} />
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-[10px] text-muted">
                    {opd.email && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 shrink-0" /> {opd.email}
                      </p>
                    )}
                    {opd.phone && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Phone className="h-3 w-3 shrink-0" /> {opd.phone}
                      </p>
                    )}
                    {opd.address && (
                      <p className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0" /> <span className="line-clamp-2">{opd.address}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
                    <Link href={`/applications?opd=${opd.id}`} className="btn-outline btn-sm flex-1">
                      <Boxes className="h-3.5 w-3.5" /> Aplikasi
                    </Link>
                    {opd.website && (
                      <a href={opd.website} target="_blank" rel="noreferrer" className="btn-outline btn-sm" title="Website OPD">
                        <Globe className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Link href={`/opds?q=${encodeURIComponent(opd.name)}`} className="btn-outline btn-sm" title="Detail">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    {admin && (
                      <Modal
                        title="Hapus perangkat daerah?"
                        description="Tindakan ini tidak dapat dibatalkan."
                        trigger={
                          <button className="btn-ghost btn-sm text-rose-500 dark:text-rose-400" title="Hapus">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <form action={deleteOpd} className="space-y-4">
                          <input type="hidden" name="id" value={opd.id} />
                          <p className="text-sm text-muted">
                            <span className="font-semibold text-fg">{opd.name}</span> akan dihapus. OPD yang masih memiliki
                            aplikasi terdaftar tidak dapat dihapus.
                          </p>
                          <div className="flex justify-end">
                            <ConfirmSubmit message={`Hapus ${opd.name}?`} className="btn-danger">
                              <Trash2 className="h-4 w-4" /> Hapus permanen
                            </ConfirmSubmit>
                          </div>
                        </form>
                      </Modal>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}