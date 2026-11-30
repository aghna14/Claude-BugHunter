import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, ScanSearch, Award, FileText, ArrowUpRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { LogoMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  // Server-side check (verifies the session against the DB, including
  // revocation) so an already signed-in user never sees the login form.
  if (await getSessionUser()) redirect("/");

  const [apps, vulns, certs] = await Promise.all([
    prisma.application.count(),
    prisma.vulnerability.count(),
    prisma.certificate.count({ where: { status: "ACTIVE" } }),
  ]);

  const features = [
    { icon: ScanSearch, title: "Asesmen & Pentest", desc: "Uji keamanan aplikasi OPD dengan standar OWASP." },
    { icon: Award, title: "Sertifikasi Watermark", desc: "Badge verifikasi resmi untuk dipasang di website OPD." },
    { icon: FileText, title: "Laporan PDF", desc: "Laporan eksekutif dan teknis siap diserahkan." },
  ];

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1.06fr_0.94fr]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#060810] p-12 lg:flex">
        <div className="absolute inset-0 bg-mesh opacity-90" />
        <div className="absolute inset-0 bg-grid opacity-[0.22]" />
        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-indigo-600/25 blur-[110px]" />
        <div className="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-fuchsia-600/20 blur-[120px]" />

        <div className="relative z-10 flex items-center gap-3">
          <LogoMark className="h-11 w-11" />
          <div className="leading-tight">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold tracking-tight text-white">LINMAS</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-indigo-200">
                Ciamis
              </span>
            </div>
            <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-white/45">
              Keamanan Aplikasi OPD
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-indigo-200 backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Portal resmi Dinas Komunikasi dan Informatika
          </div>
          <h1 className="text-balance text-[42px] font-bold leading-[1.08] tracking-tight text-white">
            Keamanan aplikasi perangkat daerah,{" "}
            <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
              terukur dan tersertifikasi.
            </span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/55">
            Satu platform untuk mengelola asesmen keamanan, memantau kerentanan, menerbitkan sertifikat, dan
            memverifikasi aplikasi OPD Kabupaten Ciamis.
          </p>

          <div className="mt-9 grid gap-3">
            {features.map((f) => (
              <div key={f.title} className="flex items-center gap-3.5 rounded-xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 backdrop-blur">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500/30 to-violet-500/20 ring-1 ring-inset ring-white/10">
                  <f.icon className="h-4 w-4 text-indigo-200" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white/90">{f.title}</p>
                  <p className="text-xs text-white/45">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
          {[
            { label: "Aplikasi terpantau", value: apps },
            { label: "Temuan dianalisis", value: vulns },
            { label: "Sertifikat aktif", value: certs },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-bold text-white">{s.value}</p>
              <p className="text-[11px] text-white/45">{s.label}</p>
            </div>
          ))}
        </div>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="absolute right-5 top-5 flex items-center gap-1">
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="h-10 w-10" />
            <div>
              <p className="text-lg font-bold tracking-tight">LINMAS Ciamis</p>
              <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Keamanan Aplikasi OPD</p>
            </div>
          </div>

          <div className="mb-7">
            <h2 className="text-[26px] font-bold tracking-tight">Selamat datang kembali</h2>
            <p className="mt-1.5 text-sm text-muted">
              Masuk menggunakan akun Diskominfo atau akun operator perangkat daerah Anda.
            </p>
          </div>

          <LoginForm />

          <p className="mt-4 text-center text-xs text-muted">
            Belum punya akun operator OPD?{" "}
            <Link href="/register" className="font-medium text-accent hover:underline">
              Ajukan akun
            </Link>
          </p>

          <div className="mt-8 flex items-center justify-between border-t border-line pt-5 text-[11px] text-muted">
            <span>© 2026 Diskominfo Kabupaten Ciamis</span>
            <a href="https://ciamiskab.go.id" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-fg">
              ciamiskab.go.id <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted/80">
            Dengan masuk, Anda menyetujui kebijakan keamanan informasi Pemerintah Kabupaten Ciamis. Seluruh aktivitas
            di portal ini dicatat untuk keperluan audit.
          </p>
        </div>
      </main>
    </div>
  );
}