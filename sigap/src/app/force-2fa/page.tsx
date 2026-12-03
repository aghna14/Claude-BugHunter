import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { readPendingEnrollment } from "@/lib/two-factor";
import { abortPendingEnrollmentAction } from "@/app/actions/auth";
import { LogoMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { TwoFactorSettings } from "@/components/two-factor-settings";

export const metadata: Metadata = { title: "Aktivasi Verifikasi Dua Langkah" };
export const dynamic = "force-dynamic";

/**
 * Mandatory 2FA enrolment for privileged roles.
 *
 * Reached only through the short-lived pending-enrolment cookie issued after a
 * correct password (see `loginAction`). No real session exists while it is
 * pending, so the page lives outside the dashboard shell. It intentionally
 * keeps rendering after the code has been verified (the pending cookie stays
 * until the user confirms they saved the recovery codes), which is why the
 * guard keys off the pending cookie rather than the 2FA flag.
 */
export default async function ForceTwoFactorPage() {
  const session = await getSessionUser();

  const pending = await readPendingEnrollment();
  if (!pending) redirect(session ? "/" : "/login");

  const user = await prisma.user.findUnique({
    where: { id: pending.userId },
    select: { id: true, name: true, email: true, role: true, isActive: true, tokenVersion: true, twoFactorEnabled: true },
  });
  if (!user || !user.isActive || user.tokenVersion !== pending.tokenVersion) {
    redirect("/login");
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center bg-bg px-4 py-10 text-fg">
      <div className="pointer-events-none absolute inset-0 bg-mesh opacity-40" />
      <div className="relative w-full max-w-xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5" aria-label="LINMAS Ciamis">
            <LogoMark className="h-9 w-9" />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight">LINMAS</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                Ciamis
              </span>
            </span>
          </div>
          <ThemeToggle className="border border-line" />
        </div>

        <div className="card p-5 sm:p-7">
          <div className="mb-5 flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 ring-1 ring-inset ring-indigo-500/20">
              <ShieldCheck className="h-5 w-5 text-accent" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
                Keamanan Wajib
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight">
                Aktifkan Verifikasi Dua Langkah
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Hai <span className="font-medium text-fg">{user.name}</span>, peran Anda mewajibkan
                verifikasi dua langkah. Selesaikan pengaturan ini untuk masuk ke portal LINMAS.
              </p>
            </div>
          </div>

          <TwoFactorSettings
            mode="forced"
            required
            initialEnabled={user.twoFactorEnabled}
            email={user.email}
          />

          <form action={abortPendingEnrollmentAction} className="mt-5 border-t border-line pt-4 text-center">
            <button type="submit" className="text-[12px] font-medium text-muted transition hover:text-fg">
              Gunakan akun lain
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}