"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import {
  abortTwoFactorAction,
  loginAction,
  verifyTwoFactorAction,
  type LoginState,
  type TwoFactorState,
} from "@/app/actions/auth";
import { OtpInput } from "@/components/otp-input";
import { CaptchaField } from "@/components/captcha-field";

const demoAccounts = [
  { label: "Super Admin", email: "admin@ciamiskab.go.id", password: "Admin#123", icon: ShieldCheck },
  { label: "Auditor", email: "auditor@ciamiskab.go.id", password: "Auditor#123", icon: UserCog },
  { label: "Operator OPD", email: "disdik@ciamiskab.go.id", password: "Opd#1234", icon: Building2 },
];

/**
 * Login card. The credentials step is unchanged; when the signed-in account has
 * two-factor enabled the server returns `twoFactor: true` and this component
 * switches to the OTP step instead of navigating.
 */
export function LoginForm() {
  const [restartKey, setRestartKey] = useState(0);
  return <LoginFlow key={restartKey} onRestart={() => setRestartKey((key) => key + 1)} />;
}

function LoginFlow({ onRestart }: { onRestart: () => void }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  // A failed submit may have consumed the challenge; remount to fetch a new one.
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => {
    if (state.error) setCaptchaKey((key) => key + 1);
  }, [state]);

  if (state.twoFactor) {
    return <TwoFactorStep email={state.email ?? email} onRestart={onRestart} />;
  }

  return (
    <div className="w-full">
      <form action={formAction} className="space-y-4">
        {state.error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-500 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        <div>
          <label htmlFor="email" className="label">
            Alamat Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@ciamiskab.go.id"
              className="input pl-10"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="label">
              Password
            </label>
            <a href="mailto:diskominfo@ciamiskab.go.id?subject=Reset%20Password%20LINMAS" className="mb-1.5 text-xs font-medium text-accent hover:underline">
              Lupa password?
            </a>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
              className="input px-10"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted transition-colors hover:text-fg"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-line accent-indigo-500" />
          Ingat perangkat ini selama 7 hari
        </label>

        <CaptchaField key={captchaKey} />

        <button type="submit" disabled={pending} className="btn-primary h-11 w-full text-[15px]">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          {pending ? "Memverifikasi..." : "Masuk ke Portal"}
        </button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Akun demo</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {demoAccounts.map((acct) => {
          const Icon = acct.icon;
          return (
            <button
              key={acct.label}
              type="button"
              onClick={() => {
                setEmail(acct.email);
                setPassword(acct.password);
              }}
              className="group flex flex-col items-start gap-1.5 rounded-xl border border-line bg-surface-2/60 p-3 text-left transition-all hover:border-accent/40 hover:bg-surface-2"
            >
              <Icon className="h-4 w-4 text-accent" />
              <span className="text-xs font-semibold text-fg">{acct.label}</span>
              <span className="w-full truncate text-[10px] text-muted">{acct.email}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-[11px] text-muted">
        Klik salah satu akun demo untuk mengisi kredensial secara otomatis.
      </p>
    </div>
  );
}

function TwoFactorStep({ email, onRestart }: { email: string; onRestart: () => void }) {
  const [state, formAction, pending] = useActionState<TwoFactorState, FormData>(verifyTwoFactorAction, {});
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [leaving, startLeave] = useTransition();

  const canSubmit = useRecovery ? code.trim().length >= 8 : code.length === 6;

  const backToCredentials = () => {
    startLeave(async () => {
      await abortTwoFactorAction();
      onRestart();
    });
  };

  return (
    <div className="w-full">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 ring-1 ring-inset ring-indigo-500/20">
          <ShieldCheck className="h-5 w-5 text-accent" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent">Verifikasi Dua Langkah</p>
          <h3 className="mt-1 text-lg font-bold tracking-tight">Masukkan kode authenticator</h3>
          <p className="mt-1 text-sm text-muted">
            Buka <span className="font-medium text-fg">Google Authenticator</span> dan masukkan 6 digit kode untuk{" "}
            <span className="font-medium text-fg">{email}</span>.
          </p>
        </div>
      </div>

      {state.expired ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-sm text-amber-600 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.error ?? "Sesi verifikasi kedaluwarsa. Silakan masuk kembali."}</span>
          </div>
          <button type="button" onClick={backToCredentials} disabled={leaving} className="btn-primary h-11 w-full">
            {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeft className="h-4 w-4" />}
            Kembali ke formulir masuk
          </button>
        </div>
      ) : (
        <>
          <form action={formAction} className="space-y-4">
            {state.error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-500 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{state.error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <label className="label mb-0">{useRecovery ? "Kode pemulihan" : "Kode 6 digit"}</label>
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((v) => !v);
                    setCode("");
                  }}
                  className="mb-1.5 text-[11px] font-medium text-accent hover:underline"
                >
                  {useRecovery ? "Pakai kode authenticator" : "Pakai kode pemulihan"}
                </button>
              </div>
              {useRecovery ? (
                <input
                  name="code"
                  autoFocus
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={pending}
                  placeholder="XXXXX-XXXXX"
                  className="input text-center font-mono uppercase tracking-[0.3em]"
                />
              ) : (
                <OtpInput
                  name="code"
                  size="lg"
                  autoFocus
                  disabled={pending}
                  onChange={setCode}
                />
              )}
              <p className="mt-2 text-[11px] text-muted">
                {useRecovery
                  ? "Masukkan salah satu kode pemulihan yang Anda simpan saat mengaktifkan 2FA."
                  : "Kode berganti setiap 30 detik. Pastikan jam perangkat Anda akurat."}
              </p>
            </div>

            <button
              type="submit"
              disabled={pending || !canSubmit}
              className="btn-primary h-11 w-full text-[15px]"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {pending ? "Memverifikasi..." : "Verifikasi & Masuk"}
            </button>
          </form>

          <button
            type="button"
            onClick={backToCredentials}
            disabled={leaving}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium text-muted transition hover:text-fg disabled:opacity-60"
          >
            {leaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            Gunakan akun lain
          </button>
        </>
      )}
    </div>
  );
}