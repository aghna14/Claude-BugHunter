"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, LogIn, Mail, ShieldCheck, UserCog, Building2, AlertCircle } from "lucide-react";
import { loginAction, type LoginState } from "@/app/actions/auth";

const demoAccounts = [
  { label: "Super Admin", email: "admin@ciamiskab.go.id", password: "Admin#123", icon: ShieldCheck },
  { label: "Auditor", email: "auditor@ciamiskab.go.id", password: "Auditor#123", icon: UserCog },
  { label: "Operator OPD", email: "disdik@ciamiskab.go.id", password: "Opd#1234", icon: Building2 },
];

export function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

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

        <button type="submit" disabled={pending} className="btn-primary h-11 w-full text-[15px]">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          {pending ? "Memverifikasi…" : "Masuk ke Portal"}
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