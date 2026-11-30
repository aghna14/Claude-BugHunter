"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand";
import { RegisterForm } from "@/components/register-form";
import { RegisterScene } from "@/components/register-scene";
import { ThemeToggle } from "@/components/theme-toggle";

type OpdOption = { id: string; name: string; code: string };

/** Jagged "torn paper" silhouettes for the two card halves. */
const LEFT_CLIP =
  "polygon(0% 0%, 58% 0%, 55% 6%, 60% 12%, 54% 19%, 59% 26%, 53% 33%, 58% 40%, 52% 47%, 57% 54%, 53% 61%, 58% 68%, 52% 75%, 57% 82%, 54% 89%, 59% 95%, 56% 100%, 0% 100%)";
const RIGHT_CLIP =
  "polygon(100% 0%, 51% 0%, 48% 6%, 53% 12%, 47% 19%, 52% 26%, 46% 33%, 51% 40%, 45% 47%, 50% 54%, 46% 61%, 51% 68%, 45% 75%, 50% 82%, 47% 89%, 52% 95%, 49% 100%, 100% 100%)";

type Phase = "closed" | "closing" | "open";

/** The halves travel for this long before the real form takes over. */
const JOIN_MS = 1350;

/** Faint ghost of the form, torn in two with the paper. */
function GhostField({ textarea }: { textarea?: boolean }) {
  return (
    <div>
      <div className="mb-1.5 h-2.5 w-[34%] rounded bg-current opacity-[0.09]" />
      <div
        className={`rounded-xl border border-current/10 bg-current opacity-[0.04] ${
          textarea ? "h-[92px]" : "h-[42px]"
        }`}
      />
    </div>
  );
}

function GhostForm() {
  return (
    <div className="absolute inset-0 p-5 sm:p-7" aria-hidden>
      <div className="flex items-center gap-2.5">
        <div className="h-9 w-9 shrink-0 rounded-lg bg-current opacity-[0.08]" />
        <div className="h-5 w-[62%] rounded-md bg-current opacity-[0.13]" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3 w-full rounded bg-current opacity-[0.06]" />
        <div className="h-3 w-[78%] rounded bg-current opacity-[0.06]" />
      </div>
      <div className="mt-5 space-y-3.5">
        <GhostField />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <GhostField />
          <GhostField />
        </div>
        <GhostField />
        <GhostField />
        <GhostField textarea />
        <div className="h-11 rounded-xl bg-current opacity-[0.09]" />
        <div className="mx-auto h-2.5 w-[62%] rounded bg-current opacity-[0.05]" />
      </div>
    </div>
  );
}

/**
 * Full-screen animated registration page.
 *
 * Same data and the exact same {@link RegisterForm} + `submitAccountRequest`
 * as before — only the presentation changed: the card starts torn in two and
 * two hansip guards walk in from the sides and press the halves together.
 */
export function RegisterExperience({ opds }: { opds: OpdOption[] }) {
  const [phase, setPhase] = useState<Phase>("closed");
  const [animate, setAnimate] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);

  // Respect reduced motion: show the whole card straight away.
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setAnimate(false);
      setPhase("open");
    }
  }, []);

  // Start joining once the guards' room has painted (or after a safety delay).
  useEffect(() => {
    if (phase !== "closed") return;
    const id = window.setTimeout(() => setPhase("closing"), sceneReady ? 300 : 1500);
    return () => window.clearTimeout(id);
  }, [phase, sceneReady]);

  // Once the halves meet, swell into the real card and reveal the form.
  useEffect(() => {
    if (phase !== "closing") return;
    const id = window.setTimeout(() => setPhase("open"), animate ? JOIN_MS : 0);
    return () => window.clearTimeout(id);
  }, [phase, animate]);

  const coverStyle: CSSProperties = {
    opacity: phase === "open" ? 0 : 1,
    // `undefined` lets the .register-cover-stage media query shrink the stage on
    // phones; switching to identity on open makes it swell into the real card.
    transform: phase === "open" ? "translate3d(0, 0, 0) scale(1)" : undefined,
    transition: animate
      ? phase === "open"
        ? "transform 760ms cubic-bezier(0.22, 1, 0.36, 1), opacity 540ms ease 70ms"
        : "opacity 240ms ease"
      : "none",
    willChange: "transform, opacity",
  };

  const halfStyle = (side: "left" | "right"): CSSProperties => ({
    transform:
      phase === "closed"
        ? side === "left"
          ? "translate3d(-19%, 2.5%, 0) rotate(-1.6deg)"
          : "translate3d(19%, -2%, 0) rotate(1.6deg)"
        : "translate3d(0, 0, 0) rotate(0deg)",
    transition: animate ? `transform ${JOIN_MS}ms cubic-bezier(0.33, 0, 0.15, 1)` : "none",
    willChange: "transform",
  });

  const halfFace = (side: "left" | "right"): CSSProperties => ({
    position: "absolute",
    inset: 0,
    borderRadius: "1.5rem",
    border: "1px solid var(--line)",
    backgroundColor: "var(--card)",
    color: "var(--fg)",
    backgroundImage:
      "linear-gradient(180deg, rgba(255,255,255,0.055), rgba(255,255,255,0) 24%), radial-gradient(120% 70% at 18% 0%, rgba(255,255,255,0.05), transparent 62%)",
    clipPath: side === "left" ? LEFT_CLIP : RIGHT_CLIP,
    // The offset shadow paints a pale "torn fibre" line along the tear.
    filter:
      side === "left"
        ? "drop-shadow(2px 0 0 rgba(190,201,255,0.22)) drop-shadow(0 28px 50px rgba(0,0,0,0.55))"
        : "drop-shadow(-2px 0 0 rgba(190,201,255,0.22)) drop-shadow(0 28px 50px rgba(0,0,0,0.55))",
  });

  const contentStyle: CSSProperties = {
    opacity: phase === "open" ? 1 : 0,
    transform: phase === "open" ? "translate3d(0,0,0)" : "translate3d(0, 10px, 0) scale(0.994)",
    filter: phase === "open" ? "blur(0px)" : "blur(6px)",
    transition: animate
      ? "opacity 620ms ease, transform 720ms cubic-bezier(0.22, 1, 0.36, 1), filter 640ms ease"
      : "none",
    transitionDelay: animate && phase === "open" ? "160ms" : "0ms",
    pointerEvents: phase === "open" ? "auto" : "none",
  };

  // The card's own paper is opaque from the moment the halves meet, so the room
  // and the guards can never ghost through the form while it crossfades in.
  const cardBgStyle: CSSProperties = {
    opacity: phase === "open" ? 1 : 0,
    transition: animate ? "opacity 260ms ease" : "none",
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#05060d] text-white">
      {/* Animated room + the two guards carrying the card halves together. */}
      <RegisterScene
        className="pointer-events-none fixed inset-0 z-0"
        onReady={() => setSceneReady(true)}
      />

      {/* Cinematic vignettes over the canvas. */}
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(125%_95%_at_50%_0%,transparent_42%,rgba(5,6,13,0.72)_100%)]" />
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[1] h-28 bg-[linear-gradient(to_bottom,rgba(5,6,13,0.92),transparent)]" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[1] h-52 bg-[linear-gradient(to_top,rgba(5,6,13,0.95),transparent)]" />

      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-5 pb-8 pt-5 sm:px-8">
        {/* ---------------- Top bar ---------------- */}
        <header className="flex items-center justify-between gap-3">
          <Link href="/login" className="flex items-center gap-2.5" aria-label="LINMAS Ciamis">
            <LogoMark className="h-9 w-9" />
            <span className="leading-tight">
              <span className="flex items-baseline gap-1.5">
                <span className="text-[16px] font-bold tracking-tight text-white">LINMAS</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-indigo-200">
                  Ciamis
                </span>
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-white/45">
                Pendaftaran Operator OPD
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[12px] font-semibold text-white/75 backdrop-blur transition hover:border-white/25 hover:text-white sm:inline-flex"
            >
              Sudah punya akun <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <ThemeToggle className="border border-white/10 bg-white/5 text-white/75 backdrop-blur hover:bg-white/10 hover:text-white" />
          </div>
        </header>

        {/* ---------------- Main ---------------- */}
        <main className="flex flex-1 flex-col justify-start pt-[22dvh] sm:pt-[20dvh] lg:justify-center lg:pt-0 lg:pb-6">
          {/* Register stage: real form card + the two torn halves on top. */}
          <div className="register-stage relative mx-auto w-full max-w-[640px]">
            {/* The real, interactive card (revealed once joined). */}
            <div className="relative z-10">
              <div
                aria-hidden
                className="absolute inset-0 rounded-3xl border border-line bg-card/95 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl"
                style={cardBgStyle}
              />
              <div
                className="relative p-5 text-fg sm:p-7"
                style={contentStyle}
                inert={phase !== "open"}
              >
                <div className="mb-1 flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/20">
                    <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  </span>
                  <h1 className="text-xl font-bold tracking-tight">Ajukan akun operator OPD</h1>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Lengkapi data berikut. Permohonan akan diverifikasi Diskominfo sebelum akun dibuat dan
                  diaktifkan.
                </p>

                <RegisterForm opds={opds} />
              </div>
            </div>

            {/* Purely decorative torn halves that the guards slide together. */}
            <div
              aria-hidden
              className="register-cover-stage pointer-events-none absolute inset-0 z-20"
              style={coverStyle}
            >
              {/* Soft glow that flares as the halves fuse. */}
              <div
                className="register-fuse pointer-events-none absolute -inset-6 rounded-[2rem]"
                style={{
                  opacity: phase === "closing" ? 1 : 0,
                  animation:
                    animate && phase === "closing"
                      ? `registerFuse ${JOIN_MS}ms ease-out both`
                      : undefined,
                }}
              />

              {(["left", "right"] as const).map((side) => (
                <div key={side} className="absolute inset-0" style={halfStyle(side)}>
                  <div style={halfFace(side)}>
                    <GhostForm />
                  </div>
                </div>
              ))}

              {/* The seam where the two halves meet. */}
              <div
                className="register-seam"
                style={{
                  animation:
                    animate && phase === "closing"
                      ? `registerSeam ${JOIN_MS}ms ease-out both`
                      : "none",
                  opacity: phase === "closing" ? undefined : 0,
                }}
              />
            </div>
          </div>

          <p className="mt-4 text-center text-xs text-white/50">
            Sudah punya akun?{" "}
            <Link href="/login" className="font-medium text-indigo-300 hover:underline">
              Masuk di sini
            </Link>
          </p>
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
        </footer>
      </div>
    </div>
  );
}