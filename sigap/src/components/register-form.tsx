"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { submitAccountRequest, type RegisterState } from "@/app/actions/registration";
import { CaptchaField } from "@/components/captcha-field";

type OpdOption = { id: string; name: string; code: string };

export function RegisterForm({ opds }: { opds: OpdOption[] }) {
  const [state, formAction, pending] = useActionState<RegisterState, FormData>(submitAccountRequest, {});
  // A failed submit may have consumed the challenge; remount to fetch a new one.
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => {
    if (state.error) setCaptchaKey((key) => key + 1);
  }, [state]);

  if (state.ok) {
    return (
      <div className="mt-6 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
        <div className="flex items-start gap-2.5 text-emerald-600 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="text-sm font-semibold">Permohonan diterima</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Tim Diskominfo akan memverifikasi data Anda. Setelah disetujui, administrator akan menyampaikan
              informasi akun dan password awal secara aman.
            </p>
          </div>
        </div>
        <Link href="/login" className="btn-outline mt-4 w-full justify-center">
          Kembali ke halaman masuk
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-5 space-y-3.5">
      {state.error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-500 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      <div>
        <label htmlFor="reg-name" className="label">
          Nama lengkap *
        </label>
        <input id="reg-name" name="name" required minLength={3} className="input" placeholder="Nama lengkap" autoComplete="name" />
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="reg-email" className="label">
            Email dinas *
          </label>
          <input
            id="reg-email"
            name="email"
            type="email"
            required
            className="input"
            placeholder="nama@ciamiskab.go.id"
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="reg-phone" className="label">
            Nomor telepon
          </label>
          <input id="reg-phone" name="phone" type="tel" className="input" placeholder="08xx-xxxx-xxxx" autoComplete="tel" />
        </div>
      </div>

      <div>
        <label htmlFor="reg-opd" className="label">
          Perangkat daerah *
        </label>
        <select id="reg-opd" name="opdId" required className="input" defaultValue="">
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
        <label htmlFor="reg-job" className="label">
          Jabatan
        </label>
        <input id="reg-job" name="jobTitle" className="input" placeholder="Contoh: Pranata Komputer" />
      </div>

      <div>
        <label htmlFor="reg-reason" className="label">
          Alasan kebutuhan akses
        </label>
        <textarea
          id="reg-reason"
          name="reason"
          rows={3}
          maxLength={1000}
          className="input resize-y"
          placeholder="Jelaskan singkat kebutuhan Anda mengakses LINMAS."
        />
      </div>

      {/* Honeypot — hidden from people, tempting to bots. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="reg-website">Website</label>
        <input id="reg-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <CaptchaField key={captchaKey} />

      <button type="submit" disabled={pending} className="btn-primary h-11 w-full text-[15px]">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {pending ? "Mengirim..." : "Kirim Permohonan"}
      </button>

      <p className="text-center text-[10px] leading-relaxed text-muted">
        Permohonan akan diverifikasi Diskominfo. Akun tidak aktif sampai disetujui administrator.
      </p>
    </form>
  );
}