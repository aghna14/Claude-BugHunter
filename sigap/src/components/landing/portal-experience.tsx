"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  FilePlus2,
  FileSignature,
  FileText,
  Hand,
  Inbox,
  Layers,
  LogIn,
  QrCode,
  Radar,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { LogoMark } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { RegisterForm } from "@/components/register-form";
import { PortalScene, type PortalPhase } from "./portal-scene";
import { SERVICES } from "./services";
import { cn } from "@/lib/utils";

export type LandingStats = {
  apps: number;
  opds: number;
  certs: number;
  fixed: number;
};

export type OpdOption = { id: string; name: string; code: string };

const SERVICE_ICON = {
  register: FilePlus2,
  login: LogIn,
  verify: QrCode,
} as const;

const STEPS = [
  { key: "sealed", label: "Gerbang" },
  { key: "opening", label: "Ruang Izin" },
  { key: "inside", label: "Pilih Layanan" },
] as const;

const CAPABILITIES = [
  { icon: ScanSearch, title: "Asesmen & Pentest", desc: "Uji keamanan aplikasi OPD dengan pendekatan OWASP dan skor risiko terukur." },
  { icon: ShieldAlert, title: "Manajemen Kerentanan", desc: "Triase temuan, tenggat SLA, bukti, dan disposisi dalam satu alur yang dapat diaudit." },
  { icon: Radar, title: "Pemindaian Internal & Eksternal", desc: "Pemindai bawaan plus impor Acunetix, Nessus, Burp, ZAP, dan Nikto otomatis." },
  { icon: FileSignature, title: "Sertifikasi & TTE", desc: "Terbitkan sertifikat 12 bulan dan tandatangani dokumen lewat gateway PSrE." },
  { icon: QrCode, title: "Watermark & Verifikasi QR", desc: "Badge resmi untuk website OPD dengan QR menuju halaman verifikasi publik." },
  { icon: FileText, title: "Laporan PDF", desc: "Laporan eksekutif dan teknis berkop resmi, siap diserahkan ke pimpinan maupun OPD." },
] as const;

const FLOW = [
  { icon: FilePlus2, title: "Ajukan Aplikasi", desc: "OPD mendaftarkan aplikasi dan data sistem elektroniknya." },
  { icon: Inbox, title: "Review Diskominfo", desc: "Tim menelaah kelengkapan dan menetapkan ruang lingkup asesmen." },
  { icon: Radar, title: "Asesmen Keamanan", desc: "Pemindaian, pengujian, dan pencatatan temuan dengan bukti." },
  { icon: RefreshCw, title: "Perbaikan Temuan", desc: "OPD memperbaiki; status diverifikasi hingga tuntas." },
  { icon: Award, title: "Sertifikasi & Watermark", desc: "Sertifikat diterbitkan, ditandatangani, dan siap diverifikasi." },
] as const;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const handler = () => setReduced(mq.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);
  return reduced;
}

function StepBar({ active }: { active: number }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/35 p-1 backdrop-blur">
      {STEPS.map((step, i) => (
        <div
          key={step.key}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors sm:text-[11px]",
            i === active ? "bg-white/10 text-white" : i < active ? "text-indigo-300/80" : "text-white/35",
          )}
        >
          <span
            className={cn(
              "grid h-4 w-4 place-items-center rounded-full text-[9px]",
              i < active
                ? "bg-indigo-500/30 text-indigo-200"
                : i === active
                  ? "bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white"
                  : "bg-white/10 text-white/50",
            )}
          >
            {i < active ? <CheckCircle2 className="h-3 w-3" /> : i + 1}
          </span>
          <span className="hidden sm:inline">{step.label}</span>
        </div>
      ))}
    </div>
  );
}

export function PortalExperience({
  stats,
  opdOptions,
}: {
  stats: LandingStats;
  opdOptions: OpdOption[];
}) {
  const [phase, setPhase] = useState<PortalPhase>("sealed");
  const [selected, setSelected] = useState<number | null>(null);
  const [chipHover, setChipHover] = useState<number | null>(null);
  const [sceneHover, setSceneHover] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginClosing, setLoginClosing] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerClosing, setRegisterClosing] = useState(false);
  const [certCode, setCertCode] = useState("");
  const [certError, setCertError] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const reduced = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  // Greet the visitor with the browser's Indonesian text-to-speech voice.
  const speak = useCallback(
    (text: string) => {
      if (!soundOn) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "id-ID";
        utterance.rate = 0.97;
        utterance.pitch = 1.02;
        utterance.volume = 1;
        const voices = synth.getVoices() || [];
        const idVoice =
          voices.find((v) => /^id[-_]/i.test(v.lang)) ||
          voices.find((v) => /indones/i.test(v.name));
        if (idVoice) utterance.voice = idVoice;
        synth.speak(utterance);
      } catch {
        /* Speech synthesis unavailable — stay silent. */
      }
    },
    [soundOn],
  );

  // Warm up the voice list (populated asynchronously in some browsers).
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const load = () => {
      try {
        synth.getVoices();
      } catch {
        /* ignore */
      }
    };
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => {
      synth.removeEventListener?.("voiceschanged", load);
      try {
        synth.cancel();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const enter = useCallback(() => {
    if (phase !== "sealed") return;
    setSelected(null);
    setSheetOpen(false);
    setPhase("opening");
    clearTimer();
    speak("Selamat datang di Aplikasi Linmas Diskominfo Ciamis.");
    timer.current = setTimeout(() => setPhase("inside"), reduced ? 450 : 2650);
  }, [phase, reduced, clearTimer, speak]);

  const reset = useCallback(() => {
    clearTimer();
    setSelected(null);
    setChipHover(null);
    setSceneHover(null);
    setPhase("sealed");
    speak("Terima kasih sudah berkunjung di Aplikasi Linmas Diskominfo Ciamis.");
  }, [clearTimer, speak]);

  const select = useCallback((index: number | null) => {
    setSelected(index);
    setCertCode("");
    setCertError(false);
  }, []);

  // The login lives inside the room: instead of leaving for /login, the guard
  // slides the portal card in from the right (same form + action as before).
  const openLogin = useCallback(() => {
    setSelected(null);
    setSheetOpen(false);
    setLoginClosing(false);
    setLoginOpen(true);
  }, []);

  const closeLogin = useCallback(() => {
    setLoginClosing(true);
    window.setTimeout(() => {
      setLoginOpen(false);
      setLoginClosing(false);
    }, 360);
  }, []);

  // Registration likewise lives inside the room: the "Ajukan Izin" card slides
  // the real registration form in, using the same form + server action as
  // /register so nothing about the sign-up flow changes.
  const openRegister = useCallback(() => {
    setSelected(null);
    setSheetOpen(false);
    setRegisterClosing(false);
    setRegisterOpen(true);
  }, []);

  const closeRegister = useCallback(() => {
    setRegisterClosing(true);
    window.setTimeout(() => {
      setRegisterOpen(false);
      setRegisterClosing(false);
    }, 360);
  }, []);

  const handleSceneHover = useCallback((index: number | null) => setSceneHover(index), []);

  useEffect(() => () => clearTimer(), [clearTimer]);

  useEffect(() => {
    if (!sheetOpen && !loginOpen && !registerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (loginOpen) closeLogin();
      else if (registerOpen) closeRegister();
      else setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, loginOpen, registerOpen, closeLogin, closeRegister]);

  // Focus the first field once the portal card has settled.
  useEffect(() => {
    if (!loginOpen) return;
    const id = window.setTimeout(() => {
      document.getElementById("email")?.focus({ preventScroll: true });
    }, 360);
    return () => window.clearTimeout(id);
  }, [loginOpen]);

  useEffect(() => {
    if (!registerOpen) return;
    const id = window.setTimeout(() => {
      document.getElementById("reg-name")?.focus({ preventScroll: true });
    }, 360);
    return () => window.clearTimeout(id);
  }, [registerOpen]);

  const activeStep = useMemo(
    () => (phase === "sealed" ? 0 : phase === "opening" ? 1 : 2),
    [phase],
  );

  function submitCert(event: FormEvent) {
    event.preventDefault();
    const value = certCode.trim();
    if (!value) {
      setCertError(true);
      return;
    }
    window.location.assign(`/verify/${encodeURIComponent(value)}`);
  }

  const flowStats = [
    { icon: Layers, label: "Aplikasi", value: stats.apps, tint: "text-indigo-300" },
    { icon: ShieldCheck, label: "OPD", value: stats.opds, tint: "text-cyan-300" },
    { icon: Award, label: "Sertifikat", value: stats.certs, tint: "text-emerald-300" },
    { icon: CheckCircle2, label: "Tuntas", value: stats.fixed, tint: "text-violet-300" },
  ];

  const certService = selected !== null ? SERVICES[selected] : null;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#05060d] text-white">
      {/* Ambient backdrop glows behind the canvas */}
      <div className="pointer-events-none absolute inset-0">
        <div className="landing-aurora-a absolute -left-32 top-0 h-[34rem] w-[34rem] rounded-full bg-indigo-600/20 blur-[130px]" />
        <div className="landing-aurora-b absolute -right-32 bottom-0 h-[34rem] w-[34rem] rounded-full bg-fuchsia-600/18 blur-[140px]" />
      </div>

      <PortalScene
        phase={phase}
        selected={selected}
        hover={chipHover}
        onSelect={select}
        onHover={handleSceneHover}
        onEnter={enter}
        className="absolute inset-0"
      />

      {/* Cinematic vignettes */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(130%_100%_at_50%_0%,transparent_45%,rgba(5,6,13,0.6)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32 bg-[linear-gradient(to_bottom,rgba(5,6,13,0.9),transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-64 bg-[linear-gradient(to_top,rgba(5,6,13,0.96),transparent)]" />

      {/* ---------------- Top HUD ---------------- */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
        <Link href="/" className="pointer-events-auto flex items-center gap-2.5" aria-label="LINMAS Ciamis">
          <LogoMark className="h-8 w-8" />
          <span className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-bold tracking-tight text-white sm:text-base">LINMAS</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-indigo-200">
              Ciamis
            </span>
          </span>
        </Link>

        <div className="pointer-events-auto hidden md:block">
          <StepBar active={activeStep} />
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {phase !== "sealed" && (
            <button
              type="button"
              onClick={reset}
              aria-label="Tutup gerbang dan kembali ke awal"
              title="Tutup gerbang"
              className="group inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-[12px] font-semibold text-white/75 backdrop-blur transition hover:border-rose-300/30 hover:bg-rose-500/10 hover:text-white sm:px-3"
            >
              <DoorClosed className="h-3.5 w-3.5 text-rose-300" />
              <span className="hidden sm:inline">Tutup Gerbang</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSoundOn((on) => {
                const next = !on;
                if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                  try {
                    window.speechSynthesis.cancel();
                  } catch {
                    /* ignore */
                  }
                }
                return next;
              });
            }}
            aria-label={soundOn ? "Matikan suara satpam" : "Nyalakan suara satpam"}
            title={soundOn ? "Suara satpam aktif" : "Suara satpam nonaktif"}
            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-white/75 backdrop-blur transition hover:border-white/25 hover:text-white"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-white/40" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-[12px] font-semibold text-white/75 backdrop-blur transition hover:border-white/25 hover:text-white sm:px-3"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
            <span className="hidden sm:inline">Kapabilitas</span>
          </button>
          </div>
      </header>

      {/* ---------------- Sealed ---------------- */}
      {phase === "sealed" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-5 pb-8 pt-20 text-center sm:px-10 sm:pb-10 sm:pt-24">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-[radial-gradient(70%_60%_at_50%_20%,rgba(5,6,13,0.72),transparent_72%)]" />
          <div className="relative mx-auto max-w-3xl animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[10px] font-medium text-indigo-200 backdrop-blur sm:text-[11px]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Portal Layanan Perizinan &amp; Keamanan Aplikasi
            </span>
            <h1 className="mt-4 text-balance text-[30px] font-bold leading-[1.05] tracking-tight sm:text-[46px] lg:text-[54px]">
              Buka gerbang, masuk{" "}
              <span className="bg-gradient-to-r from-indigo-300 via-violet-200 to-cyan-300 bg-clip-text text-transparent">
                ruang izin digital.
              </span>
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-white/60 sm:text-[15px]">
              Satu ruang untuk mengajukan izin, asesmen keamanan, sertifikasi, dan verifikasi aplikasi
              perangkat daerah Kabupaten Ciamis.
            </p>
          </div>

          <div className="mx-auto w-full max-w-xl animate-fade-up delay-2">
            <div className="flex flex-col items-center justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={enter}
                className="pointer-events-auto group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_16px_44px_-14px_rgba(99,102,241,0.95)] transition hover:brightness-110 active:brightness-95 sm:w-auto"
              >
                <DoorOpen className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                Buka Gerbang Izin
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="pointer-events-auto inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white/80 backdrop-blur transition hover:border-white/25 hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <Sparkles className="h-4 w-4 text-indigo-300" /> Kapabilitas
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t border-white/10 pt-4">
              {flowStats.map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <item.icon className={cn("h-4 w-4", item.tint)} />
                  <div className="text-left">
                    <p className="text-lg font-bold leading-none text-white">
                      {new Intl.NumberFormat("id-ID").format(item.value)}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-none text-white/40">{item.label}</p>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-3 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-white/35">
              <DoorOpen className="h-3 w-3" /> Klik untuk membuka gerbang
            </p>
          </div>
        </div>
      )}

      {/* ---------------- Opening ---------------- */}
      {phase === "opening" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 text-center">
          <div className="relative h-14 w-14">
            <span className="absolute inset-0 rounded-full border-2 border-white/10" />
            <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-indigo-400 border-r-cyan-300" />
            <DoorOpen className="absolute inset-0 m-auto h-5 w-5 text-indigo-200" />
          </div>
          <div className="animate-fade-up">
            <p className="text-sm font-semibold text-white">Membuka gerbang…</p>
            <p className="mt-1 text-[11px] text-white/45">Memasuki ruang izin digital</p>
          </div>
        </div>
      )}

      {/* ---------------- Inside ---------------- */}
      {phase === "inside" && selected === null && !sheetOpen && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-4 pb-4 pt-16 sm:px-8 sm:pb-6 sm:pt-20">
          <div className="mx-auto max-w-2xl animate-fade-up text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-300">
              Ruang Izin Digital
            </p>
            <h2 className="mt-1.5 text-balance text-2xl font-bold tracking-tight sm:text-[32px]">
              Selamat datang. Pilih layanan Anda.
            </h2>
            <p className="mt-1.5 text-[11px] text-white/45 sm:text-xs">
              Klik salah satu panel di dalam ruangan, atau pilih kartu di bawah.
            </p>
          </div>

          <div className="pointer-events-auto mx-auto w-full max-w-4xl animate-fade-up delay-2">
            <div className="rounded-2xl border border-white/10 bg-black/40 p-2.5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-3">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {SERVICES.map((service, i) => {
                  const Icon = SERVICE_ICON[service.id];
                  const active = chipHover === i || sceneHover === i;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      data-service-card={service.id}
                      onClick={() => select(i)}
                      onMouseEnter={() => setChipHover(i)}
                      onMouseLeave={() => setChipHover(null)}
                      onFocus={() => setChipHover(i)}
                      onBlur={() => setChipHover(null)}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border p-2.5 text-left backdrop-blur transition-all duration-200 sm:rounded-xl sm:p-3.5",
                        active
                          ? "border-white/30 bg-white/[0.08]"
                          : "border-white/10 bg-white/[0.03] hover:border-white/25",
                      )}
                      style={
                        active
                          ? {
                            boxShadow: `0 0 0 1px ${service.accentCss}55, 0 18px 40px -20px ${service.accentCss}`,
                          }
                          : undefined
                      }
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-8 sm:w-8"
                          style={{
                            color: service.accentCss,
                            backgroundColor: `${service.accentCss}1f`,
                          }}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <p className="text-[11px] font-semibold leading-tight text-white sm:text-[13px]">
                          {service.title}
                        </p>
                        <ArrowUpRight className="ml-auto hidden h-3.5 w-3.5 text-white/25 transition group-hover:text-white/70 sm:block" />
                      </div>
                      <p className="mt-1.5 hidden text-[11px] leading-snug text-white/45 sm:block">
                        {service.sub}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 grid grid-cols-4 gap-1 border-t border-white/10 pt-2 sm:mt-3 sm:gap-2">
                {flowStats.map((item) => (
                  <div key={item.label} className="flex items-center gap-1.5 px-1">
                    <item.icon className={cn("h-3.5 w-3.5 shrink-0", item.tint)} />
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold leading-none text-white">
                        {new Intl.NumberFormat("id-ID").format(item.value)}
                      </p>
                      <p className="mt-0.5 truncate text-[9px] leading-none text-white/40">
                        {item.label}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-white/30">
                <Hand className="h-3 w-3" />
                <span className="hidden sm:inline">Sentuh panel 3D atau pilih kartu</span>
                <span className="sm:hidden">Pilih layanan</span>
              </p>
              <button
                type="button"
                onClick={reset}
                aria-label="Tutup gerbang dan kembali ke awal"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55 backdrop-blur transition hover:border-rose-300/30 hover:bg-rose-500/10 hover:text-white"
              >
                <DoorClosed className="h-3 w-3 text-rose-300" /> Tutup Gerbang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Selected detail ---------------- */}
      {phase === "inside" && selected !== null && !sheetOpen && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-end justify-center p-4 sm:items-center sm:p-8">
          <div className="pointer-events-auto max-h-[88dvh] w-full max-w-md animate-fade-up overflow-y-auto rounded-3xl border border-white/12 bg-[#080b16]/93 p-5 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-6">
            {certService && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p
                      className="text-[10px] font-bold uppercase tracking-[0.2em]"
                      style={{ color: certService.accentCss }}
                    >
                      {certService.eyebrow}
                    </p>
                    <h3 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                      {certService.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => select(null)}
                    aria-label="Tutup detail"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-2.5 text-[13px] leading-relaxed text-white/60">{certService.desc}</p>

                {certService.id === "verify" ? (
                  <form onSubmit={submitCert} className="mt-4">
                    <label
                      htmlFor="room-cert-code"
                      className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-white/40"
                    >
                      Nomor sertifikat
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="room-cert-code"
                        value={certCode}
                        onChange={(event) => {
                          setCertCode(event.target.value);
                          setCertError(false);
                        }}
                        placeholder="SIGAP-2026-0001"
                        autoComplete="off"
                        className={cn(
                          "w-full rounded-xl border bg-[#05070f] px-3.5 py-2.5 font-mono text-[13px] text-white placeholder:text-white/25 focus:outline-none focus:ring-2",
                          certError
                            ? "border-rose-400/60 focus:ring-rose-400/30"
                            : "border-white/12 focus:border-indigo-400/60 focus:ring-indigo-400/25",
                        )}
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2.5 text-[13px] font-semibold text-white transition hover:brightness-110"
                      >
                        Cek <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className={cn("mt-1.5 text-[10px]", certError ? "text-rose-300" : "text-white/35")}>
                      {certError ? "Nomor sertifikat wajib diisi." : "Contoh: SIGAP-2026-0001 atau LINMAS-2026-0001."}
                    </p>
                  </form>
                ) : (
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                    {certService.id === "login" || certService.id === "register" ? (
                      <button
                        type="button"
                        onClick={certService.id === "login" ? openLogin : openRegister}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-5 py-3 text-[13px] font-semibold text-white transition hover:brightness-110"
                      >
                        {certService.cta}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <Link
                        href={certService.href}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-5 py-3 text-[13px] font-semibold text-white transition hover:brightness-110"
                      >
                        {certService.cta}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => select(null)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white"
                    >
                      Pilih lain
                    </button>
                  </div>
                )}

                {certService.id === "verify" && (
                  <button
                    type="button"
                    onClick={() => select(null)}
                    className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-white/40 transition hover:text-white/70"
                  >
                    <ArrowRight className="h-3 w-3 rotate-180" /> Pilih layanan lain
                  </button>
                )}

                <button
                  type="button"
                  onClick={reset}
                  className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-white/40 transition hover:text-white/70"
                >
                  <RotateCcw className="h-3 w-3" /> Kembali ke gerbang
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------------- Capabilities sheet ---------------- */}
      {sheetOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Tutup"
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div className="relative max-h-[86dvh] w-full max-w-3xl animate-fade-up overflow-y-auto rounded-3xl border border-white/12 bg-[#080b16]/96 p-5 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.95)] sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-300">Kapabilitas</p>
                <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Satu platform, seluruh siklus keamanan aplikasi
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-white/55">
                  Dari pengajuan hingga watermark terverifikasi — semua tercatat dan dapat ditindaklanjuti.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Tutup kapabilitas"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/60 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {CAPABILITIES.map((item) => (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-400/25">
                    <item.icon className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-white">{item.title}</p>
                    <p className="mt-1 text-[12px] leading-snug text-white/50">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-300">
                Alur sertifikasi
              </p>
              <p className="mt-1.5 text-[13px] font-semibold text-white">
                Dari pengajuan ke sertifikat terverifikasi
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {FLOW.map((step, index) => (
                  <div key={step.title} className="relative flex gap-2.5 lg:flex-col lg:gap-2">
                    <span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#0a0d19] text-indigo-300">
                      <step.icon className="h-4 w-4" />
                      <span className="absolute -right-1.5 -top-1.5 grid h-4.5 w-4.5 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[9px] font-bold text-white">
                        {index + 1}
                      </span>
                    </span>
                    <div>
                      <p className="text-[12px] font-semibold text-white">{step.title}</p>
                      <p className="mt-1 text-[11px] leading-snug text-white/45">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="inline-flex items-center gap-1.5 text-[11px] text-white/40">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Seluruh aktivitas tercatat untuk audit.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={openLogin}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-[12px] font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
                >
                  Masuk <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={openRegister}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2.5 text-[12px] font-semibold text-white transition hover:brightness-110"
                >
                  Ajukan Akun <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="mt-4 text-center text-[10px] leading-relaxed text-white/30">
              © 2026 Dinas Komunikasi dan Informatika Kabupaten Ciamis · LINMAS — Sistem
              Informasi Gerbang Aplikasi &amp; Pengamanan.
            </p>
          </div>
        </div>
      )}

      {/* ---------------- Login, switched in over the room ---------------- */}
      {loginOpen && (
        <div
          className={cn("portal-switch-overlay", loginClosing && "is-closing")}
          role="dialog"
          aria-modal="true"
          aria-label="Masuk ke portal"
        >
          <button
            type="button"
            aria-label="Tutup formulir masuk"
            onClick={closeLogin}
            className="portal-switch-backdrop cursor-default border-0 p-0"
          />

          <div className="portal-switch-card">
            <div className="relative rounded-3xl border border-line bg-card/95 p-6 text-fg shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-7">
              <div className="mb-6 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
                    Portal Resmi · Diskominfo Ciamis
                  </p>
                  <h2 className="mt-2 text-[24px] font-bold tracking-tight">
                    Selamat datang kembali
                  </h2>
                  <p className="mt-1.5 text-sm text-muted">
                    Masuk menggunakan akun Diskominfo atau akun operator perangkat daerah Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeLogin}
                  aria-label="Tutup formulir masuk"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-2/60 text-muted transition hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <LoginForm />

              <p className="mt-4 text-center text-xs text-muted">
                Belum punya akun operator OPD?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setLoginOpen(false);
                    openRegister();
                  }}
                  className="font-medium text-accent hover:underline"
                >
                  Ajukan akun
                </button>
              </p>
            </div>

            <button
              type="button"
              onClick={closeLogin}
              className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium text-white/50 transition hover:text-white"
            >
              <ArrowRight className="h-3 w-3 rotate-180" /> Kembali ke ruang izin
            </button>
          </div>
        </div>
      )}

      {/* ---------------- Register, switched in over the room ---------------- */}
      {registerOpen && (
        <div
          className={cn("portal-switch-overlay", registerClosing && "is-closing")}
          role="dialog"
          aria-modal="true"
          aria-label="Pendaftaran operator OPD"
        >
          <button
            type="button"
            aria-label="Tutup formulir pendaftaran"
            onClick={closeRegister}
            className="portal-switch-backdrop cursor-default border-0 p-0"
          />

          <div className="portal-switch-card portal-switch-card--wide">
            <div className="relative rounded-3xl border border-line bg-card/95 p-6 text-fg shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-7">
              <div className="mb-1 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-500/10">
                    <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
                      Pendaftaran Operator OPD
                    </p>
                    <h2 className="mt-1 text-xl font-bold tracking-tight">
                      Ajukan akun operator OPD
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeRegister}
                  aria-label="Tutup formulir pendaftaran"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-2/60 text-muted transition hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                Lengkapi data berikut. Permohonan akan diverifikasi Diskominfo sebelum akun dibuat dan diaktifkan.
              </p>

              <RegisterForm opds={opdOptions} />
            </div>

            <button
              type="button"
              onClick={closeRegister}
              className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium text-white/50 transition hover:text-white"
            >
              <ArrowRight className="h-3 w-3 rotate-180" /> Kembali ke ruang izin
            </button>
          </div>
        </div>
      )}
    </div>
  );
}