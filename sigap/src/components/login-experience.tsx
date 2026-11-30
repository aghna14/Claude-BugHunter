"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  Award,
  FileText,
  Layers,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { LogoMark } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { LoginScene } from "@/components/login-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export type LoginStats = {
  apps: number;
  vulns: number;
  certs: number;
};

const FEATURES = [
  { icon: ScanSearch, title: "Asesmen & Pentest", desc: "Uji keamanan aplikasi OPD dengan standar OWASP." },
  { icon: Award, title: "Sertifikasi Watermark", desc: "Badge verifikasi resmi untuk dipasang di website OPD." },
  { icon: FileText, title: "Laporan PDF", desc: "Laporan eksekutif dan teknis siap diserahkan." },
] as const;

/**
 * Full-screen animated login page.
 *
 * Same data and the exact same {@link LoginForm} + `loginAction` as before —
 * only the presentation changed: a Three.js reception room backs the page and
 * the hansip guard shoves the login card into place on load.
 */
export function LoginExperience({ stats }: { stats: LoginStats }) {
  const [pushed, setPushed] = useState(false);
  const [animate, setAnimate] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);

  // Respect reduced motion: reveal the card immediately, without the shove.
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setAnimate(false);
      setPushed(true);
    }
  }, []);

  // Push the card in once the guard's room has painted (or after a safety
  // delay if WebGL is unavailable), so the shove and the card line up.
  useEffect(() => {
    if (pushed) return;
    const id = window.setTimeout(() => setPushed(true), sceneReady ? 620 : 1500);
    return () => window.clearTimeout(id);
  }, [pushed, sceneReady]);

  // The card starts hidden off the right edge, then the guard shoves it
  // leftward into place — so the entrance clearly comes from the satpam.
  const cardStyle: CSSProperties = {
    opacity: pushed ? 1 : 0,
    transform: pushed
      ? "translate3d(0, 0, 0) rotate(0deg) scale(1)"
      : "translate3d(56%, 10%, 0) rotate(6deg) scale(0.84)",
    transition: animate
      ? "transform 1250ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease-out"
      : "none",
    willChange: "transform, opacity",
  };

  const statItems = [
    { icon: Layers, label: "Aplikasi terpantau", value: stats.apps, tint: "text-indigo-300" },
    { icon: ShieldCheck, label: "Temuan dianalisis", value: stats.vulns, tint: "text-cyan-300" },
    { icon: Award, label: "Sertifikat aktif", value: stats.certs, tint: "text-emerald-300" },
  ];

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#05060d] text-white">
      {/* Animated 3D room + the guard who pushes the card in. */}
      <LoginScene
        className="pointer-events-none fixed inset-0 z-0"
        onReady={() => setSceneReady(true)}
      />

      {/* Cinematic vignettes over the canvas. */}
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(125%_95%_at_50%_0%,transparent_42%,rgba(5,6,13,0.72)_100%)]" />
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[1] h-28 bg-[linear-gradient(to_bottom,rgba(5,6,13,0.92),transparent)]" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[1] h-52 bg-[linear-gradient(to_top,rgba(5,6,13,0.95),transparent)]" />

      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-7xl flex-col px-5 pb-6 pt-5 sm:px-8 lg:px-12">
        {/* ---------------- Top bar ---------------- */}
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5" aria-label="LINMAS Ciamis">
            <LogoMark className="h-9 w-9" />
            <span className="leading-tight">
              <span className="flex items-baseline gap-1.5">
                <span className="text-[16px] font-bold tracking-tight text-white">LINMAS</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-indigo-200">
                  Ciamis
                </span>
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-white/45">
                Keamanan Aplikasi OPD
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[12px] font-semibold text-white/75 backdrop-blur transition hover:border-white/25 hover:text-white sm:inline-flex"
            >
              Beranda <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <ThemeToggle className="border border-white/10 bg-white/5 text-white/75 backdrop-blur hover:bg-white/10 hover:text-white" />
          </div>
        </header>

        {/* ---------------- Main ---------------- */}
        <main className="flex flex-1 flex-col justify-start py-4 xl:grid xl:grid-cols-[1.02fr_0.98fr] xl:items-center xl:gap-12 xl:py-8">
          {/* Hero — desktop */}
          <section className="hidden max-w-md xl:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11px] font-medium text-indigo-200 backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Portal resmi Dinas Komunikasi dan Informatika
            </div>

            <h1 className="mt-5 text-balance text-[40px] font-bold leading-[1.08] tracking-tight text-white">
              Keamanan aplikasi perangkat daerah,{" "}
              <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-cyan-300 bg-clip-text text-transparent">
                terukur dan tersertifikasi.
              </span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/55">
              Satu platform untuk mengelola asesmen keamanan, memantau kerentanan, menerbitkan
              sertifikat, dan memverifikasi aplikasi OPD Kabupaten Ciamis.
            </p>

            <div className="mt-7 grid gap-2.5">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="flex items-center gap-3.5 rounded-xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 backdrop-blur"
                >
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

            <div className="mt-7 grid grid-cols-3 gap-4 border-t border-white/10 pt-5">
              {statItems.map((item) => (
                <div key={item.label}>
                  <p className="text-2xl font-bold text-white">
                    {new Intl.NumberFormat("id-ID").format(item.value)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/45">{item.label}</p>
                </div>
              ))}
            </div>
          </section>

          {/* The pushed login card */}
          <section className="mx-auto w-full max-w-[430px] pt-[40dvh] xl:pt-0">
            <div
              className="rounded-3xl border border-line bg-card/92 p-6 text-fg shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-7"
              style={cardStyle}
            >
              <div className="mb-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
                  Portal Resmi · Diskominfo Ciamis
                </p>
                <h2 className="mt-2 text-[24px] font-bold tracking-tight">Selamat datang kembali</h2>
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
            </div>

            {/* Compact stats — mobile */}
            <div className="mt-4 grid grid-cols-3 gap-2 xl:hidden">
              {statItems.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 backdrop-blur"
                >
                  <item.icon className={cn("h-3.5 w-3.5", item.tint)} />
                  <p className="mt-1 text-[15px] font-bold leading-none text-white">
                    {new Intl.NumberFormat("id-ID").format(item.value)}
                  </p>
                  <p className="mt-1 text-[9px] leading-none text-white/40">{item.label}</p>
                </div>
              ))}
            </div>
          </section>
        </main>

        {/* ---------------- Footer ---------------- */}
        <footer className="mt-2 border-t border-white/10 pt-4 text-[11px] text-white/40">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Diskominfo Kabupaten Ciamis</span>
            <a
              href="https://ciamiskab.go.id"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-white"
            >
              ciamiskab.go.id <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-white/30">
            Dengan masuk, Anda menyetujui kebijakan keamanan informasi Pemerintah Kabupaten Ciamis.
            Seluruh aktivitas di portal ini dicatat untuk keperluan audit.
          </p>
        </footer>
      </div>
    </div>
  );
}
