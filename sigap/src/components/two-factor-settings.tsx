"use client";

import { useEffect, useState, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from "lucide-react";
import {
  confirmTwoFactorSetup,
  disableTwoFactor,
  startTwoFactorSetup,
  type TwoFactorConfirmState,
  type TwoFactorDisableState,
  type TwoFactorSetupState,
} from "@/app/actions/settings";
import { OtpInput } from "@/components/otp-input";
import { cn } from "@/lib/utils";

type TwoFactorSettingsProps = {
  initialEnabled: boolean;
  email: string;
};

export function TwoFactorSettings({ initialEnabled, email }: TwoFactorSettingsProps) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [showSetup, setShowSetup] = useState(false);
  const [confirmingDisable, setConfirmingDisable] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  const [setup, setupAction, setupPending] = useActionState<TwoFactorSetupState, FormData>(
    startTwoFactorSetup,
    {},
  );
  const [confirm, confirmAction, confirmPending] = useActionState<TwoFactorConfirmState, FormData>(
    confirmTwoFactorSetup,
    {},
  );
  const [disable, disableAction, disablePending] = useActionState<TwoFactorDisableState, FormData>(
    disableTwoFactor,
    {},
  );

  useEffect(() => {
    setEnabled(initialEnabled);
  }, [initialEnabled]);

  useEffect(() => {
    if (setup.qrSvg) setShowSetup(true);
  }, [setup.qrSvg]);

  useEffect(() => {
    if (confirm.ok) {
      setEnabled(true);
      setShowSetup(false);
      setCode("");
      router.refresh();
    }
  }, [confirm.ok, router]);

  useEffect(() => {
    if (disable.ok) {
      setEnabled(false);
      setConfirmingDisable(false);
      setShowSetup(false);
      router.refresh();
    }
  }, [disable.ok, router]);

  const copySecret = async () => {
    if (!setup.secret) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset",
              enabled
                ? "bg-emerald-500/10 text-emerald-500 ring-emerald-500/20"
                : "bg-surface text-muted ring-line",
            )}
          >
            {enabled ? <ShieldCheck className="h-5 w-5" /> : <ShieldOff className="h-5 w-5" />}
          </span>
          <div>
            <p className="text-sm font-semibold">
              {enabled ? "Verifikasi dua langkah aktif" : "Verifikasi dua langkah nonaktif"}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {enabled
                ? "Setiap login memerlukan kode 6 digit dari Google Authenticator Anda."
                : "Tambahkan lapisan keamanan dengan kode 6 digit dari Google Authenticator."}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "badge shrink-0",
            enabled
              ? "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400"
              : "bg-surface-2 text-muted ring-line",
          )}
        >
          {enabled ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {enabled ? "Aktif" : "Nonaktif"}
        </span>
      </div>

      {/* Enable */}
      {!enabled && !showSetup && (
        <form action={setupAction} className="space-y-3">
          {setup.error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-500 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{setup.error}</span>
            </div>
          )}
          <button type="submit" disabled={setupPending} className="btn-primary">
            {setupPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
            {setupPending ? "Menyiapkan..." : "Aktifkan Google Authenticator"}
          </button>
          <p className="text-[11px] leading-relaxed text-muted">
            Anda akan memindai QR code dengan aplikasi Google Authenticator, lalu mengonfirmasi kode 6 digit
            pertamanya. 2FA baru aktif setelah kode berhasil diverifikasi.
          </p>
        </form>
      )}

      {/* QR + confirmation */}
      {!enabled && showSetup && setup.qrSvg && (
        <div className="grid gap-5 rounded-xl border border-line bg-surface-2/30 p-4 sm:grid-cols-[210px_1fr]">
          <div className="space-y-2">
            <div
              className="mx-auto w-full max-w-[200px] rounded-xl border border-line bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
              aria-label="QR code Google Authenticator"
              dangerouslySetInnerHTML={{ __html: setup.qrSvg }}
            />
            <p className="flex items-center justify-center gap-1.5 text-[10px] uppercase tracking-wider text-muted">
              <QrCode className="h-3 w-3" /> Pindai QR
            </p>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-fg">1. Pindai dengan Google Authenticator</p>
              <p className="text-[11px] leading-relaxed text-muted">
                Buka aplikasi, ketuk <span className="font-medium text-fg">+</span> →{" "}
                <span className="font-medium text-fg">Pindai kode QR</span>. Untuk{" "}
                <span className="font-medium text-fg">{email}</span>.
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-muted">Tidak bisa memindai? Masukkan kunci ini secara manual:</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[12px] tracking-wide text-fg">
                  {setup.secret}
                </code>
                <button
                  type="button"
                  onClick={copySecret}
                  className="btn-outline btn-sm shrink-0"
                  aria-label="Salin kunci authenticator"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Tersalin" : "Salin"}
                </button>
              </div>
            </div>

            <form action={confirmAction} className="space-y-3 border-t border-line pt-3">
              <p className="text-xs font-semibold text-fg">2. Masukkan kode 6 digit</p>
              {confirm.error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{confirm.error}</span>
                </div>
              )}
              <OtpInput name="code" disabled={confirmPending} onChange={setCode} />
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={confirmPending || code.length !== 6} className="btn-primary btn-sm">
                  {confirmPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  {confirmPending ? "Memverifikasi..." : "Verifikasi & Aktifkan"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSetup(false);
                    setCode("");
                  }}
                  disabled={confirmPending}
                  className="btn-ghost btn-sm"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disable */}
      {enabled && (
        <div className="space-y-3">
          {!confirmingDisable ? (
            <button
              type="button"
              onClick={() => setConfirmingDisable(true)}
              className="btn-danger"
            >
              <ShieldOff className="h-4 w-4" /> Nonaktifkan 2FA
            </button>
          ) : (
            <form action={disableAction} className="space-y-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-4">
              <p className="text-xs font-semibold text-fg">Konfirmasi password untuk menonaktifkan 2FA</p>
              <p className="text-[11px] leading-relaxed text-muted">
                Setelah dinonaktifkan, login hanya memerlukan email dan password. Pastikan Anda memahami risikonya.
              </p>
              {disable.error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{disable.error}</span>
                </div>
              )}
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Password akun Anda"
                className="input max-w-sm"
              />
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={disablePending} className="btn-danger btn-sm">
                  {disablePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldOff className="h-3.5 w-3.5" />}
                  {disablePending ? "Menonaktifkan..." : "Ya, nonaktifkan 2FA"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDisable(false)}
                  disabled={disablePending}
                  className="btn-ghost btn-sm"
                >
                  Batal
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}