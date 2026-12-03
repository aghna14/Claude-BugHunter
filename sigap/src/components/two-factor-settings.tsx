"use client";

import { useEffect, useState, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from "lucide-react";
import {
  confirmPendingTwoFactorSetup,
  confirmTwoFactorSetup,
  disableTwoFactor,
  regenerateRecoveryCodes,
  startPendingTwoFactorSetup,
  startTwoFactorSetup,
  type TwoFactorConfirmState,
  type TwoFactorDisableState,
  type TwoFactorRecoveryState,
  type TwoFactorSetupState,
} from "@/app/actions/settings";
import { completePendingEnrollmentAction } from "@/app/actions/auth";
import { OtpInput } from "@/components/otp-input";
import { cn } from "@/lib/utils";

type TwoFactorSettingsProps = {
  initialEnabled: boolean;
  email: string;
  /** True for roles where 2FA is mandatory (cannot be disabled). */
  required?: boolean;
  /** Remaining unused recovery codes (Settings view). */
  initialRecoveryCount?: number;
  /** "forced" is the pre-session enrolment flow at /force-2fa. */
  mode?: "settings" | "forced";
};

export function TwoFactorSettings({
  initialEnabled,
  email,
  required = false,
  initialRecoveryCount = 0,
  mode = "settings",
}: TwoFactorSettingsProps) {
  const forced = mode === "forced";
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  // The QR only exists after the setup action runs, so we always start on the
  // intro state; the "Aktifkan Sekarang" button kicks the flow off. (Starting on
  // the QR state would show an empty panel with no way forward.)
  const [showSetup, setShowSetup] = useState(false);
  const [confirmingDisable, setConfirmingDisable] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [remaining, setRemaining] = useState(initialRecoveryCount);
  const [hideCodes, setHideCodes] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [codesCopied, setCodesCopied] = useState(false);

  const [setup, setupAction, setupPending] = useActionState<TwoFactorSetupState, FormData>(
    forced ? startPendingTwoFactorSetup : startTwoFactorSetup,
    {},
  );
  const [confirm, confirmAction, confirmPending] = useActionState<TwoFactorConfirmState, FormData>(
    forced ? confirmPendingTwoFactorSetup : confirmTwoFactorSetup,
    {},
  );
  const [disable, disableAction, disablePending] = useActionState<TwoFactorDisableState, FormData>(
    disableTwoFactor,
    {},
  );
  const [regenerate, regenerateAction, regeneratePending] = useActionState<
    TwoFactorRecoveryState,
    FormData
  >(regenerateRecoveryCodes, {});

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
      setHideCodes(false);
      if (!forced) router.refresh();
    }
  }, [confirm.ok, forced, router]);

  useEffect(() => {
    if (disable.ok) {
      setEnabled(false);
      setConfirmingDisable(false);
      setShowSetup(false);
      setRemaining(0);
      router.refresh();
    }
  }, [disable.ok, router]);

  useEffect(() => {
    if (regenerate.ok) {
      setRegenerating(false);
      setRemaining(10);
      setHideCodes(false);
    }
  }, [regenerate.ok]);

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

  const issuedCodes = confirm.recoveryCodes ?? null;
  const regeneratedCodes = regenerate.recoveryCodes ?? null;
  const visibleCodes = hideCodes ? null : issuedCodes ?? regeneratedCodes;

  const copyCodes = async (codes: string[]) => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCodesCopied(true);
      window.setTimeout(() => setCodesCopied(false), 2000);
    } catch {
      setCodesCopied(false);
    }
  };

  /* Shared enrolment pieces, reused by the forced flow and the settings view. */
  const enableForm = (
    <form action={setupAction} className="space-y-3">
      {setup.error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-500 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{setup.error}</span>
        </div>
      )}
      <button type="submit" disabled={setupPending} className="btn-primary">
        {setupPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
        {setupPending ? "Menyiapkan..." : forced ? "Aktifkan Sekarang" : "Aktifkan Google Authenticator"}
      </button>
      <p className="text-[11px] leading-relaxed text-muted">
        Anda akan memindai QR code dengan aplikasi Google Authenticator, lalu mengonfirmasi kode 6 digit
        pertamanya. 2FA baru aktif setelah kode berhasil diverifikasi.
      </p>
    </form>
  );

  const qrPanel = (
    <div className="grid gap-5 rounded-xl border border-line bg-surface-2/30 p-4 sm:grid-cols-[210px_1fr]">
      <div className="space-y-2">
        <div
          className="mx-auto w-full max-w-[200px] rounded-xl border border-line bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
          aria-label="QR code Google Authenticator"
          dangerouslySetInnerHTML={{ __html: setup.qrSvg ?? "" }}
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
          <OtpInput name="code" disabled={confirmPending} onChange={setCode} autoFocus />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={confirmPending || code.length !== 6} className="btn-primary btn-sm">
              {confirmPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              {confirmPending ? "Memverifikasi..." : "Verifikasi & Aktifkan"}
            </button>
            {!forced && (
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
            )}
          </div>
        </form>
      </div>
    </div>
  );

  /* ---------------- Forced flow (pre-session enrolment) ---------------- */
  if (forced) {
    if (enabled) {
      return (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-600 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {issuedCodes
                ? "Verifikasi dua langkah berhasil diaktifkan. Simpan kode pemulihan di bawah ini sebelum melanjutkan."
                : "Verifikasi dua langkah sudah aktif untuk akun Anda."}
            </span>
          </div>

          {issuedCodes ? (
            <RecoveryCodesPanel codes={issuedCodes} onCopy={copyCodes} copied={codesCopied} />
          ) : (
            <p className="text-[11px] leading-relaxed text-muted">
              Kode pemulihan hanya ditampilkan sekali saat aktivasi. Bila Anda kehilangannya, minta
              administrator melakukan reset verifikasi dua langkah.
            </p>
          )}

          <form action={completePendingEnrollmentAction}>
            <button type="submit" className="btn-primary h-11 w-full text-[15px]">
              <ShieldCheck className="h-4 w-4" /> Masuk ke Dashboard
            </button>
          </form>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3 text-sm text-amber-600 dark:text-amber-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Peran Anda mewajibkan verifikasi dua langkah. Selesaikan pengaturan ini untuk masuk ke portal
            LINMAS.
          </span>
        </div>
        {setup.qrSvg ? qrPanel : enableForm}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Freshly issued codes (settings enrolment or regenerate). */}
      {!forced && visibleCodes && (
        <div className="space-y-3">
          <RecoveryCodesPanel codes={visibleCodes} onCopy={copyCodes} copied={codesCopied} />
          <button type="button" onClick={() => setHideCodes(true)} className="btn-ghost btn-sm">
            Saya sudah menyimpan kode ini
          </button>
        </div>
      )}

      {/* Status */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset",
              enabled
                ? "bg-emerald-500/10 text-emerald-500 ring-emerald-500/20"
                : required
                  ? "bg-amber-500/10 text-amber-500 ring-amber-500/20"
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
                : required
                  ? "Peran Anda mewajibkan verifikasi dua langkah. Aktifkan sekarang untuk melanjutkan."
                  : "Tambahkan lapisan keamanan dengan kode 6 digit dari Google Authenticator."}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "badge shrink-0",
            enabled
              ? "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400"
              : required
                ? "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400"
                : "bg-surface-2 text-muted ring-line",
          )}
        >
          {enabled ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <AlertCircle className="h-3 w-3" />
          )}
          {enabled ? "Aktif" : required ? "Wajib" : "Nonaktif"}
        </span>
      </div>

      {/* Enable */}
      {!enabled && !showSetup && enableForm}

      {/* QR + confirmation */}
      {!enabled && showSetup && setup.qrSvg && qrPanel}

      {/* Recovery codes management + disable (Settings view, already enabled) */}
      {!forced && enabled && (
        <div className="space-y-3">
          <div className="rounded-xl border border-line bg-surface-2/40 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-500">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Kode pemulihan</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Gunakan bila Anda kehilangan akses ke aplikasi authenticator.{" "}
                    <span className={cn("font-medium", remaining > 0 ? "text-fg" : "text-rose-500")}>
                      {remaining} tersisa
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>

            {!regenerating ? (
              <button
                type="button"
                onClick={() => setRegenerating(true)}
                className="btn-outline btn-sm mt-3"
              >
                <KeyRound className="h-3.5 w-3.5" /> Buat ulang kode pemulihan
              </button>
            ) : (
              <form action={regenerateAction} className="mt-3 space-y-3 border-t border-line pt-3">
                <p className="text-[11px] leading-relaxed text-muted">
                  Kode lama akan langsung tidak berlaku. Masukkan password untuk melanjutkan.
                </p>
                {regenerate.error && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-300">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{regenerate.error}</span>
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
                  <button type="submit" disabled={regeneratePending} className="btn-primary btn-sm">
                    {regeneratePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    {regeneratePending ? "Membuat..." : "Buat kode baru"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegenerating(false)}
                    disabled={regeneratePending}
                    className="btn-ghost btn-sm"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}
          </div>

          {!required && (
            <div className="space-y-3">
              {!confirmingDisable ? (
                <button type="button" onClick={() => setConfirmingDisable(true)} className="btn-danger">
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

          {required && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-3 text-[11px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              Verifikasi dua langkah <span className="font-medium text-fg">wajib</span> untuk peran Anda dan tidak dapat
              dinonaktifkan. Bila Anda kehilangan perangkat, hubungi administrator untuk melakukan reset.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RecoveryCodesPanel({
  codes,
  onCopy,
  copied,
}: {
  codes: string[];
  onCopy: (codes: string[]) => void;
  copied: boolean;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <KeyRound className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold">Simpan kode pemulihan Anda</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Setiap kode hanya dapat dipakai <span className="font-medium text-fg">satu kali</span>. Kode ini
            ditampilkan sekali saja; simpan di tempat aman.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {codes.map((c) => (
          <code
            key={c}
            className="select-all rounded-lg border border-line bg-surface px-3 py-2 text-center font-mono text-[12px] tracking-wider text-fg"
          >
            {c}
          </code>
        ))}
      </div>

      <button type="button" onClick={() => onCopy(codes)} className="btn-outline btn-sm">
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Tersalin" : "Salin semua kode"}
      </button>
    </div>
  );
}