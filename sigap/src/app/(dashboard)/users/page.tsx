import {
  Building2,
  CheckCircle2,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  Users,
} from "lucide-react";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { ROLE_META } from "@/lib/constants";
import { isTwoFactorRequired } from "@/lib/two-factor-policy";
import { cn, fromNow, initials } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { RoleBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { Modal } from "@/components/modal";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { createUser, updateUser, resetUserPassword, resetUserTwoFactor, toggleUserActive, deleteUser } from "@/app/actions/users";

type OpdOption = { id: string; name: string; code: string };

function RoleSelect({ defaultValue, id }: { defaultValue?: string; id?: string }) {
  return (
    <select name="role" id={id} className="input" defaultValue={defaultValue ?? "OPD"}>
      {Object.entries(ROLE_META).map(([key, meta]) => (
        <option key={key} value={key}>
          {meta.label}
        </option>
      ))}
    </select>
  );
}

function OpdSelect({ opds, defaultValue }: { opds: OpdOption[]; defaultValue?: string | null }) {
  return (
    <select name="opdId" className="input" defaultValue={defaultValue ?? ""}>
      <option value="">— Tidak terikat OPD —</option>
      {opds.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}

function CreateUserForm({ opds }: { opds: OpdOption[] }) {
  return (
    <form action={createUser} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Nama lengkap *</label>
          <input name="name" required className="input" placeholder="Nama pengguna" />
        </div>
        <div>
          <label className="label">Email *</label>
          <input name="email" type="email" required className="input" placeholder="nama@ciamiskab.go.id" />
        </div>
        <div>
          <label className="label">Password awal *</label>
          <input name="password" type="text" required minLength={8} className="input" placeholder="Minimal 8 karakter" />
        </div>
        <div>
          <label className="label">Peran *</label>
          <RoleSelect />
        </div>
        <div>
          <label className="label">Jabatan</label>
          <input name="jobTitle" className="input" placeholder="Contoh: Pranata Komputer" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Perangkat daerah</label>
          <OpdSelect opds={opds} />
          <p className="mt-1 text-[10px] text-muted">Wajib untuk peran Operator OPD. Auditor dapat dikaitkan dengan OPD tertentu.</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Nomor telepon</label>
          <input name="phone" className="input" placeholder="08xx-xxxx-xxxx" />
        </div>
      </div>
      <div className="flex justify-end border-t border-line pt-4">
        <button type="submit" className="btn-primary">
          <UserPlus className="h-4 w-4" /> Tambah Pengguna
        </button>
      </div>
    </form>
  );
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (!canManage(user.role)) redirect("/");

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const role = typeof sp.role === "string" ? sp.role : "";
  const status = typeof sp.status === "string" ? sp.status : "";

  const and: Prisma.UserWhereInput[] = [];
  if (q) and.push({ OR: [{ name: { contains: q } }, { email: { contains: q } }, { jobTitle: { contains: q } }] });
  if (role && ROLE_META[role]) and.push({ role: role as never });
  if (status === "active") and.push({ isActive: true });
  if (status === "inactive") and.push({ isActive: false });
  const where: Prisma.UserWhereInput = and.length ? { AND: and } : {};

  const [users, opds, roleGroups, activeCount, opdCount] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { opd: true, _count: { select: { assessments: true, assignedVulns: true } } },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
    prisma.user.groupBy({ by: ["role"], _count: true }),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { role: "OPD" } }),
  ]);

  const totalUsers = roleGroups.reduce((s, g) => s + g._count, 0);
  const countRole = (r: string) => roleGroups.find((g) => g.role === r)?._count ?? 0;

  const stats = [
    { label: "Total pengguna", value: totalUsers, icon: Users, tone: "text-indigo-500", bg: "bg-indigo-500/10" },
    { label: "Akun aktif", value: activeCount, icon: UserCheck, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Auditor & admin", value: countRole("AUDITOR") + countRole("ADMIN") + countRole("SUPER_ADMIN"), icon: ShieldCheck, tone: "text-violet-500", bg: "bg-violet-500/10" },
    { label: "Operator OPD", value: opdCount, icon: Building2, tone: "text-sky-500", bg: "bg-sky-500/10" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Pengguna"
        description="Kelola akses pengguna LINMAS: administrator, auditor keamanan, dan operator perangkat daerah."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Pengguna" }]}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/users/requests" className="btn-outline">
              <Inbox className="h-4 w-4" /> Permohonan Akun
            </Link>
            <Modal
              title="Tambah pengguna baru"
              description="Buat akun untuk staf Diskominfo atau operator OPD."
              width="max-w-xl"
              trigger={
                <button className="btn-primary">
                  <Plus className="h-4 w-4" /> Pengguna Baru
                </button>
              }
            >
              <CreateUserForm opds={opds} />
            </Modal>
          </div>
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
        <form method="get" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Cari nama, email, atau jabatan..." className="input pl-9" />
          </div>
          <select name="role" defaultValue={role} className="input lg:w-48">
            <option value="">Semua peran</option>
            {Object.entries(ROLE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status} className="input lg:w-40">
            <option value="">Semua status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
          <button type="submit" className="btn-outline">
            Terapkan
          </button>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-xs text-muted">
            <span className="font-semibold text-fg">{users.length}</span> pengguna ditampilkan
          </p>
          <p className="text-[10px] uppercase tracking-wider text-muted">Kelola akses &amp; kredensial</p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th className="hidden md:table-cell">Peran</th>
                <th className="hidden lg:table-cell">Perangkat Daerah</th>
                <th className="hidden xl:table-cell">Aktivitas</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="max-w-[260px]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white"
                        style={{ background: `linear-gradient(135deg, ${u.avatarColor}, ${u.avatarColor}aa)` }}
                      >
                        {initials(u.name) || <UserRound className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-fg">{u.name}</p>
                        <p className="flex items-center gap-1 truncate text-[10px] text-muted">
                          <Mail className="h-2.5 w-2.5" /> {u.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden md:table-cell">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <RoleBadge value={u.role} />
                      {u.twoFactorEnabled ? (
                        <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
                          <ShieldCheck className="h-3 w-3" /> 2FA
                        </span>
                      ) : isTwoFactorRequired(u.role) ? (
                        <span className="badge bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400">
                          <ShieldOff className="h-3 w-3" /> 2FA wajib
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="hidden max-w-[200px] lg:table-cell">
                    <span className="block truncate text-xs">{u.opd?.name ?? "—"}</span>
                    {u.jobTitle && <span className="block truncate text-[10px] text-muted">{u.jobTitle}</span>}
                  </td>
                  <td className="hidden xl:table-cell">
                    <div className="flex items-center gap-3 text-[10px] text-muted">
                      <span title="Asesmen">{u._count.assessments} asesmen</span>
                      <span title="Temuan ditangani">{u._count.assignedVulns} temuan</span>
                    </div>
                    <span className="text-[10px] text-muted/70">{u.lastLoginAt ? `Masuk ${fromNow(u.lastLoginAt)}` : "Belum pernah masuk"}</span>
                  </td>
                  <td>
                    {u.isActive ? (
                      <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Aktif
                      </span>
                    ) : (
                      <span className="badge bg-slate-500/10 text-slate-500 ring-slate-500/20">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" /> Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Modal
                        title="Ubah pengguna"
                        description={u.email}
                        width="max-w-xl"
                        trigger={
                          <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent" title="Ubah">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <form action={updateUser} className="space-y-3">
                          <input type="hidden" name="id" value={u.id} />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <label className="label">Nama lengkap</label>
                              <input name="name" required defaultValue={u.name} className="input" />
                            </div>
                            <div>
                              <label className="label">Email</label>
                              <input name="email" type="email" required defaultValue={u.email} className="input" />
                            </div>
                            <div>
                              <label className="label">Peran</label>
                              <RoleSelect defaultValue={u.role} />
                            </div>
                            <div>
                              <label className="label">Jabatan</label>
                              <input name="jobTitle" defaultValue={u.jobTitle ?? ""} className="input" />
                            </div>
                            <div>
                              <label className="label">Telepon</label>
                              <input name="phone" defaultValue={u.phone ?? ""} className="input" />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="label">Perangkat daerah</label>
                              <OpdSelect opds={opds} defaultValue={u.opdId} />
                            </div>
                            <label className="flex items-center gap-2 sm:col-span-2">
                              <input type="checkbox" name="isActive" defaultChecked={u.isActive} className="h-4 w-4 rounded border-line accent-indigo-500" />
                              <span className="text-xs text-muted">Akun aktif (dapat masuk ke sistem)</span>
                            </label>
                          </div>
                          <div className="flex justify-end border-t border-line pt-4">
                            <button type="submit" className="btn-primary">
                              <Pencil className="h-4 w-4" /> Simpan Perubahan
                            </button>
                          </div>
                        </form>
                      </Modal>

                      <Modal
                        title="Atur ulang password"
                        description={`Tetapkan password baru untuk ${u.name}`}
                        trigger={
                          <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-amber-500" title="Reset password">
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <form action={resetUserPassword} className="space-y-3">
                          <input type="hidden" name="id" value={u.id} />
                          <div>
                            <label className="label">Password baru</label>
                            <input name="password" type="text" required minLength={8} className="input" placeholder="Minimal 8 karakter" />
                          </div>
                          <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-[10px] leading-relaxed text-muted">
                            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                            Sampaikan password baru secara aman kepada pengguna. Pengguna disarankan segera menggantinya.
                          </div>
                          <div className="flex justify-end border-t border-line pt-4">
                            <button type="submit" className="btn-primary">
                              <KeyRound className="h-4 w-4" /> Simpan Password
                            </button>
                          </div>
                        </form>
                      </Modal>

                      {(u.twoFactorEnabled || isTwoFactorRequired(u.role)) && (
                        <Modal
                          title="Reset verifikasi dua langkah"
                          description={`${u.name} akan diminta mengaktifkan ulang 2FA saat login berikutnya.`}
                          trigger={
                            <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-emerald-500" title="Reset 2FA">
                              <ShieldOff className="h-3.5 w-3.5" />
                            </button>
                          }
                        >
                          <form action={resetUserTwoFactor} className="space-y-4">
                            <input type="hidden" name="id" value={u.id} />
                            <p className="text-sm text-muted">
                              Reset akan menghapus secret authenticator dan semua kode pemulihan{" "}
                              <span className="font-semibold text-fg">{u.name}</span>, serta memaksa keluar dari semua
                              perangkat. Gunakan hanya bila pengguna kehilangan akses ke perangkatnya.
                            </p>
                            <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-[10px] leading-relaxed text-muted">
                              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              Pengguna akan diminta mengaktifkan verifikasi dua langkah lagi saat login berikutnya.
                            </div>
                            <div className="flex justify-end border-t border-line pt-4">
                              <ConfirmSubmit message={`Reset 2FA untuk ${u.name}?`} className="btn-primary">
                                <ShieldOff className="h-4 w-4" /> Reset 2FA
                              </ConfirmSubmit>
                            </div>
                          </form>
                        </Modal>
                      )}

                      <form action={toggleUserActive}>
                        <input type="hidden" name="id" value={u.id} />
                        <button
                          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent"
                          title={u.isActive ? "Nonaktifkan" : "Aktifkan"}
                          disabled={u.id === user.id}
                        >
                          {u.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        </button>
                      </form>

                      <Modal
                        title="Hapus pengguna?"
                        description="Tindakan ini tidak dapat dibatalkan."
                        trigger={
                          <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-rose-500" title="Hapus">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        }
                      >
                        <form action={deleteUser} className="space-y-4">
                          <input type="hidden" name="id" value={u.id} />
                          <p className="text-sm text-muted">
                            Akun <span className="font-semibold text-fg">{u.name}</span> ({u.email}) akan dihapus permanen.
                            Riwayat aktivitas tetap tersimpan tanpa keterkaitan pengguna.
                          </p>
                          <div className="flex justify-end">
                            <ConfirmSubmit message={`Hapus akun ${u.name}?`} className="btn-danger">
                              <Trash2 className="h-4 w-4" /> Hapus permanen
                            </ConfirmSubmit>
                          </div>
                        </form>
                      </Modal>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <EmptyState icon={Users} title="Tidak ada pengguna" description="Belum ada pengguna yang cocok dengan filter Anda." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-[11px] text-muted">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
        Gunakan prinsip hak akses minimal. Operator OPD hanya dapat melihat data instansinya sendiri, sedangkan auditor dan
        administrator dapat mengakses seluruh perangkat daerah.
      </div>
    </div>
  );
}