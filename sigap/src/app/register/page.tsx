import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { LogoMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { RegisterForm } from "@/components/register-form";

export const metadata: Metadata = { title: "Pendaftaran Operator OPD" };

export default async function RegisterPage() {
  // Already signed in? No reason to show a registration form.
  if (await getSessionUser()) redirect("/");

  const opds = await prisma.opd.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return (
    <div className="relative min-h-screen bg-bg">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.18]" />
      <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-indigo-600/10 blur-[110px]" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-fuchsia-600/10 blur-[120px]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-5 py-10">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2.5">
            <LogoMark className="h-10 w-10" />
            <div className="leading-tight">
              <p className="text-base font-bold tracking-tight">LINMAS Ciamis</p>
              <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Pendaftaran Operator OPD</p>
            </div>
          </Link>
          <ThemeToggle />
        </div>

        <div className="card p-5 sm:p-7">
          <div className="mb-1 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-500/10">
              <ShieldCheck className="h-4 w-4 text-indigo-500" />
            </span>
            <h1 className="text-xl font-bold tracking-tight">Ajukan akun operator OPD</h1>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Lengkapi data berikut. Permohonan akan diverifikasi Diskominfo sebelum akun dibuat dan diaktifkan.
          </p>

          <RegisterForm opds={opds} />
        </div>

        <p className="mt-4 text-center text-xs text-muted">
          Sudah punya akun?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Masuk di sini
          </Link>
        </p>
      </div>
    </div>
  );
}