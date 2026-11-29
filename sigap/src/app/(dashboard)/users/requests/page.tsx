import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Inbox,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { formatDate, fromNow } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Modal } from "@/components/modal";
import { approveAccountRequest, rejectAccountRequest } from "@/app/actions/registration";

export default async function AccountRequestsPage() {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/");

  const [opds, pending, decided, approvedCount, rejectedCount] = await Promise.all([
    prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
    prisma.accountRequest.findMany({
      where: { status: "PENDING" },
      include: { opd: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.accountRequest.findMany({
      where: { status: { in: ["APPROVED", "REJECTED"] } },
      include: { opd: true, decidedBy: { select: { name: true } } },
      orderBy: { decidedAt: "desc" },
      take: 20,
    }),
    prisma.accountRequest.count({ where: { status: "APPROVED" } }),
    prisma.accountRequest.count({ where: { status: "REJECTED" } }),
  ]);

  const stats = [
    { label: "Menunggu", value: pending.length, icon: Clock, tone: "text-amber-500", bg: "bg-amber-500/10" },
    { label: "Disetujui", value: approvedCount, icon: CheckCircle2, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Ditolak", value: rejectedCount, icon: XCircle, tone: "text-rose-500", bg: "bg-rose-500/10" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Permohonan Akun Operator OPD"
        description="Tinjau permohonan pendaftaran operator perangkat daerah. Akun hanya dibuat setelah disetujui administrator."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Pengguna", href: "/users" },
          { label: "Permohonan" },
        ]}
        actions={
          <Link href="/users" className="btn-ghost">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Pengguna
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs font-semibold text-fg">Menunggu persetujuan</p>
          <p className="text-[10px] uppercase tracking-wider text-muted">{pending.length} permohonan</p>
        </div>

        {pending.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Tidak ada permohonan baru"
            description="Permohonan pendaftaran operator OPD akan muncul di sini untuk ditinjau."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pemohon</th>
                  <th className="hidden md:table-cell">Perangkat Daerah</th>
                  <th className="hidden lg:table-cell">Alasan</th>
                  <th className="hidden xl:table-cell">Diajukan</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-[240px]">
                      <p className="truncate text-[13px] font-medium text-fg">{r.name}</p>
                      <p className="flex items-center gap-1 truncate text-[10px] text-muted">
                        <Mail className="h-2.5 w-2.5" /> {r.email}
                      </p>
                      {r.phone && (
                        <p className="flex items-center gap-1 truncate text-[10px] text-muted">
                          <Phone className="h-2.5 w-2.5" /> {r.phone}
                        </p>
                      )}
                    </td>
                    <td className="hidden max-w-[200px] md:table-cell">
                      <span className="flex items-center gap-1.5 truncate text-xs">
                        <Building2 className="h-3 w-3 shrink-0 text-muted" /> {r.opd.name}
                      </span>
                      {r.jobTitle && <span className="block truncate text-[10px] text-muted">{r.jobTitle}</span>}
                    </td>
                    <td className="hidden max-w-[260px] lg:table-cell">
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-muted">{r.reason || "—"}</p>
                    </td>
                    <td className="hidden whitespace-nowrap text-[10px] text-muted xl:table-cell">{fromNow(r.createdAt)}</td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Modal
                          title="Setujui permohonan"
                          description={`${r.name} — ${r.email}`}
                          width="max-w-xl"
                          trigger={
                            <button className="btn-primary btn-sm" title="Setujui & buat akun">
                              <UserCheck className="h-3.5 w-3.5" /> Setujui
                            </button>
                          }
                        >
                          <form action={approveAccountRequest} className="space-y-3">
                            <input type="hidden" name="id" value={r.id} />
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="sm:col-span-2">
                                <label className="label">Nama lengkap *</label>
                                <input name="name" required defaultValue={r.name} className="input" />
                              </div>
                              <div>
                                <label className="label">Email *</label>
                                <input name="email" type="email" required defaultValue={r.email} className="input" />
                              </div>
                              <div>
                                <label className="label">Password awal *</label>
                                <input
                                  name="password"
                                  type="text"
                                  required
                                  minLength={8}
                                  className="input"
                                  placeholder="Minimal 8 karakter"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="label">Perangkat daerah *</label>
                                <select name="opdId" required defaultValue={r.opdId} className="input">
                                  <option value="" disabled>
                                    Pilih perangkat daerah...
                                  </option>
                                  {opds.map((opd) => (
                                    <option key={opd.id} value={opd.id}>
                                      {opd.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="label">Jabatan</label>
                                <input name="jobTitle" defaultValue={r.jobTitle ?? ""} className="input" />
                              </div>
                              <div>
                                <label className="label">Telepon</label>
                                <input name="phone" defaultValue={r.phone ?? ""} className="input" />
                              </div>
                            </div>
                            <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-[10px] leading-relaxed text-muted">
                              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              Akun dibuat dengan peran Operator OPD. Sampaikan password awal melalui kanal aman dan
                              minta pengguna segera menggantinya.
                            </div>
                            <div className="flex justify-end border-t border-line pt-4">
                              <button type="submit" className="btn-primary">
                                <UserCheck className="h-4 w-4" /> Setujui &amp; Buat Akun
                              </button>
                            </div>
                          </form>
                        </Modal>

                        <Modal
                          title="Tolak permohonan"
                          description={`${r.name} — ${r.email}`}
                          trigger={
                            <button className="btn-ghost btn-sm" title="Tolak permohonan">
                              <UserX className="h-3.5 w-3.5" /> Tolak
                            </button>
                          }
                        >
                          <form action={rejectAccountRequest} className="space-y-3">
                            <input type="hidden" name="id" value={r.id} />
                            <div>
                              <label className="label">Catatan (opsional)</label>
                              <textarea
                                name="note"
                                rows={3}
                                maxLength={1000}
                                className="input resize-y"
                                placeholder="Alasan penolakan, mis. data tidak sesuai..."
                              />
                            </div>
                            <div className="flex justify-end border-t border-line pt-4">
                              <button type="submit" className="btn-danger">
                                <UserX className="h-4 w-4" /> Tolak Permohonan
                              </button>
                            </div>
                          </form>
                        </Modal>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs font-semibold text-fg">Riwayat keputusan</p>
          <p className="text-[10px] uppercase tracking-wider text-muted">{decided.length} terakhir</p>
        </div>
        {decided.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted">Belum ada permohonan yang diproses.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pemohon</th>
                  <th className="hidden md:table-cell">Perangkat Daerah</th>
                  <th>Keputusan</th>
                  <th className="hidden lg:table-cell">Diputuskan</th>
                  <th className="hidden xl:table-cell">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {decided.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-[240px]">
                      <p className="truncate text-[13px] font-medium text-fg">{r.name}</p>
                      <p className="truncate text-[10px] text-muted">{r.email}</p>
                    </td>
                    <td className="hidden max-w-[200px] truncate md:table-cell text-xs">{r.opd.name}</td>
                    <td>
                      {r.status === "APPROVED" ? (
                        <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Disetujui
                        </span>
                      ) : (
                        <span className="badge bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Ditolak
                        </span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap text-[10px] text-muted lg:table-cell">
                      {r.decidedBy?.name ?? "—"}
                      <span className="block text-muted/70">{r.decidedAt ? formatDate(r.decidedAt) : "—"}</span>
                    </td>
                    <td className="hidden max-w-[240px] xl:table-cell">
                      <p className="line-clamp-2 text-[11px] text-muted">{r.decisionNote || "—"}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}