import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  Database,
  Fingerprint,
  KeyRound,
  Laptop,
  Lock,
  Mail,
  Moon,
  Palette,
  Phone,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ROLE_META } from "@/lib/constants";
import { formatDate, formatDateTime, fromNow, initials } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { RoleBadge } from "@/components/badges";
import { ThemeToggle } from "@/components/theme-toggle";
import { updateProfile, changePassword } from "@/app/actions/settings";
import { TwoFactorSettings } from "@/components/two-factor-settings";
import { countUnusedRecoveryCodes } from "@/lib/two-factor";
import { isTwoFactorRequired } from "@/lib/two-factor-policy";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();

  const [counts, lastActivity] = await Promise.all([
    Promise.all([
      prisma.vulnerability.count({
        where: user.role === "OPD" && user.opdId ? { application: { opdId: user.opdId } } : {},
      }),
      prisma.application.count({ where: user.role === "OPD" && user.opdId ? { opdId: user.opdId } : {} }),
      prisma.assessment.count({
        where: user.role === "OPD" && user.opdId ? { application: { opdId: user.opdId } } : {},
      }),
      prisma.certificate.count({
        where: {
          status: "ACTIVE",
          ...(user.role === "OPD" && user.opdId ? { application: { opdId: user.opdId } } : {}),
        },
      }),
    ]),
    prisma.activityLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  const [vulnCount, appCount, assessmentCount, certCount] = counts;

  const twoFactorRequired = isTwoFactorRequired(user.role);
  const recoveryCount = user.twoFactorEnabled ? await countUnusedRecoveryCodes(user.id) : 0;

  const securityItems = [
    { label: "Sesi aktif", value: "1 perangkat", icon: Laptop },
    { label: "Masa berlaku sesi", value: "7 hari", icon: CalendarDays },
    { label: "Autentikasi", value: "Password + sesi terenkripsi", icon: Lock },
    {
      label: "Verifikasi 2FA",
      value: user.twoFactorEnabled ? "Aktif" : twoFactorRequired ? "Wajib" : "Nonaktif",
      icon: Smartphone,
    },
    { label: "Peran akses", value: ROLE_META[user.role]?.label ?? user.role, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaturan"
        description="Kelola profil, keamanan akun, dan preferensi tampilan LINMAS."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Pengaturan" }]}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <section className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10">
                <UserRound className="h-4 w-4 text-indigo-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Profil Pengguna</h2>
                <p className="text-xs text-muted">Informasi ini tampil pada laporan dan log aktivitas.</p>
              </div>
            </div>

            <div className="mb-5 flex items-center gap-4">
              <span
                className="grid h-16 w-16 place-items-center rounded-2xl text-xl font-bold text-white shadow-lg"
                style={{ background: `linear-gradient(135deg, ${user.avatarColor}, ${user.avatarColor}aa)` }}
              >
                {initials(user.name)}
              </span>
              <div>
                <p className="text-sm font-semibold">{user.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <RoleBadge value={user.role} />
                  {user.opd && <span className="chip text-[10px]"><Building2 className="h-3 w-3" /> {user.opd.code}</span>}
                </div>
              </div>
            </div>

            <form action={updateProfile} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Nama lengkap</label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input name="name" required defaultValue={user.name} className="input pl-9" />
                </div>
              </div>
              <div>
                <label className="label">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input name="email" type="email" required defaultValue={user.email} className="input pl-9" />
                </div>
              </div>
              <div>
                <label className="label">Nomor telepon</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input name="phone" defaultValue={user.phone ?? ""} className="input pl-9" placeholder="08xx-xxxx-xxxx" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Jabatan</label>
                <input name="jobTitle" defaultValue={user.jobTitle ?? ""} className="input" placeholder="Contoh: Analis Keamanan Informasi" />
              </div>
              <div className="sm:col-span-2 flex justify-end border-t border-line pt-4">
                <button type="submit" className="btn-primary">
                  <Save className="h-4 w-4" /> Simpan Profil
                </button>
              </div>
            </form>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-500/10">
                <KeyRound className="h-4 w-4 text-amber-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Keamanan Akun</h2>
                <p className="text-xs text-muted">Ganti password secara berkala untuk menjaga keamanan akun.</p>
              </div>
            </div>

            <form action={changePassword} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Password saat ini</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input name="currentPassword" type="password" required className="input pl-9" placeholder="••••••••" />
                </div>
              </div>
              <div>
                <label className="label">Password baru</label>
                <input name="newPassword" type="password" required minLength={8} className="input" placeholder="Minimal 8 karakter" />
              </div>
              <div>
                <label className="label">Konfirmasi password baru</label>
                <input name="confirmPassword" type="password" required minLength={8} className="input" placeholder="Ulangi password baru" />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] leading-relaxed text-muted">
                  Gunakan kombinasi huruf besar, kecil, angka, dan simbol. Minimal 8 karakter.
                </p>
                <button type="submit" className="btn-primary shrink-0">
                  <KeyRound className="h-4 w-4" /> Ubah Password
                </button>
              </div>
            </form>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/10">
                <Smartphone className="h-4 w-4 text-emerald-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Verifikasi Dua Langkah (2FA)</h2>
                <p className="text-xs text-muted">
                  {twoFactorRequired
                    ? "Wajib untuk peran Anda. Gunakan Google Authenticator untuk kode OTP 6 digit saat masuk."
                    : "Gunakan Google Authenticator untuk kode OTP 6 digit saat masuk."}
                </p>
              </div>
            </div>

            <TwoFactorSettings
              initialEnabled={user.twoFactorEnabled}
              email={user.email}
              required={twoFactorRequired}
              initialRecoveryCount={recoveryCount}
            />
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-500/10">
                <Fingerprint className="h-4 w-4 text-violet-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Aktivitas Terakhir</h2>
                <p className="text-xs text-muted">Riwayat tindakan yang Anda lakukan pada sistem.</p>
              </div>
            </div>
            <div className="space-y-0">
              {lastActivity.map((a, i) => (
                <div key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < lastActivity.length - 1 && <span className="absolute left-[11px] top-6 h-full w-px bg-line" />}
                  <span className="z-10 mt-0.5 grid h-[23px] w-[23px] shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-muted">
                    <CheckCircle2 className="h-3 w-3" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-fg">{a.action}</p>
                    <p className="truncate text-[10px] text-muted">{a.detail ?? "—"}</p>
                    <p className="text-[10px] text-muted/60">{formatDateTime(a.createdAt)}</p>
                  </div>
                </div>
              ))}
              {lastActivity.length === 0 && <p className="text-[11px] text-muted">Belum ada aktivitas tercatat.</p>}
            </div>
          </section>
        </div>

        <div className="space-y-4 xl:col-span-4">
          {user.role === "SUPER_ADMIN" && (
            <section className="card border-violet-500/30 bg-violet-500/[0.04] p-5">
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <SlidersHorizontal className="h-4 w-4 text-violet-500" /> Administrasi Sistem
              </h2>
              <p className="text-[11px] leading-relaxed text-muted">
                Atur modul pemindaian mandalam (kredensial, platform, OpenAPI auth, open redirect, IDOR/BOLA) dan batas probing.
              </p>
              <Link href="/settings/scanner" className="btn-outline mt-3 flex w-full items-center justify-center gap-1.5">
                Konfigurasi Pemindai <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <p className="mt-4 text-[11px] leading-relaxed text-muted">
                Atur gateway, kredensial, dan blok tanda tangan elektronik (TTE) untuk dokumen sertifikat.
              </p>
              <Link href="/settings/tte" className="btn-outline mt-3 flex w-full items-center justify-center gap-1.5">
                <Fingerprint className="h-3.5 w-3.5" /> Konfigurasi TTE
              </Link>
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-1 text-sm font-semibold">Ringkasan Akun</h2>
            <p className="text-[11px] text-muted">Data keanggotaan Anda pada LINMAS.</p>
            <dl className="mt-4 space-y-3 text-xs">
              {[
                { label: "Peran", value: ROLE_META[user.role]?.label ?? user.role },
                { label: "Perangkat daerah", value: user.opd?.name ?? "Diskominfo" },
                { label: "Jabatan", value: user.jobTitle ?? "—" },
                { label: "Bergabung", value: formatDate(user.createdAt, "d MMM yyyy") },
                { label: "Login terakhir", value: user.lastLoginAt ? fromNow(user.lastLoginAt) : "—" },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="text-right font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
              {[
                { label: "Temuan", value: vulnCount },
                { label: "Aplikasi", value: appCount },
                { label: "Asesmen", value: assessmentCount },
                { label: "Sertifikat", value: certCount },
              ].map((s) => (
                <div key={s.label} className="rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-center">
                  <p className="text-base font-bold leading-none">{s.value}</p>
                  <p className="mt-1 text-[9px] uppercase tracking-wider text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Palette className="h-4 w-4 text-accent" /> Tampilan
              </h2>
              <ThemeToggle className="border border-line" />
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              LINMAS mendukung mode gelap dan terang. Preferensi disimpan pada perangkat ini.
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-[11px] text-muted">
              <Moon className="h-3.5 w-3.5" /> Klik ikon untuk berganti tema.
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Keamanan Sesi
            </h2>
            <div className="space-y-2.5">
              {securityItems.map((s) => (
                <div key={s.label} className="flex items-center gap-2.5 text-[11px]">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-2">
                    <s.icon className="h-3.5 w-3.5 text-muted" />
                  </span>
                  <span className="flex-1 text-muted">{s.label}</span>
                  <span className="font-medium text-fg">{s.value}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Server className="h-4 w-4 text-accent" /> Informasi Sistem
            </h2>
            <dl className="space-y-2 text-[11px]">
              {[
                { label: "Aplikasi", value: "LINMAS Ciamis v1.0", icon: BadgeCheck },
                { label: "Basis data", value: "MySQL · Prisma ORM", icon: Database },
                { label: "Lingkungan", value: process.env.NODE_ENV === "production" ? "Produksi" : "Pengembangan", icon: Server },
                { label: "Penyedia", value: "Diskominfo Kab. Ciamis", icon: Building2 },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <dt className="flex items-center gap-1.5 text-muted">
                    <row.icon className="h-3 w-3" /> {row.label}
                  </dt>
                  <dd className="text-right font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-4 py-3">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-300" />
            <p className="text-[10px] leading-relaxed text-muted">
              Butuh bantuan teknis? Hubungi tim Diskominfo di{" "}
              <a href="mailto:diskominfo@ciamiskab.go.id" className="font-medium text-accent hover:underline">
                diskominfo@ciamiskab.go.id
              </a>
              .
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 px-4 py-2.5 text-[10px] text-muted">
            <Bell className="h-3 w-3" />
            Notifikasi akun dapat dilihat di halaman Notifikasi.
          </div>
        </div>
      </div>
    </div>
  );
}