"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { issueCaptchaAction } from "@/app/actions/captcha";
import { cn } from "@/lib/utils";

type CaptchaFieldProps = {
  /** Hidden field carrying the signed challenge. */
  tokenName?: string;
  /** Visible field the user types the answer into. */
  answerName?: string;
  className?: string;
};

/**
 * Inline CAPTCHA widget shared by the login and OPD registration forms (both
 * the full pages and their in-room modals on the landing page).
 *
 * The challenge is fetched from a server action on mount and can be refreshed
 * with the button. The answer is always checked on the server; this component
 * is purely presentational. Parents remount it (via `key`) after a failed submit
 * so a fresh challenge is fetched automatically.
 *
 * Layout is a single compact row so it adds minimal height to the forms: a small
 * challenge image, the answer input, and a refresh control.
 */
export function CaptchaField({
  tokenName = "captchaToken",
  answerName = "captchaAnswer",
  className,
}: CaptchaFieldProps) {
  const [challenge, setChallenge] = useState<{ token: string; image: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const result = await issueCaptchaAction();
      if (result?.token && result?.image) {
        setChallenge({ token: result.token, image: result.image });
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={answerName} className="label mb-0 text-[11px]">
          Verifikasi anti-bot
        </label>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
          <ShieldCheck className="h-3 w-3" /> Wajib
        </span>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-1.5 pl-2 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/20">
        <div className="relative h-9 w-[113px] shrink-0 overflow-hidden rounded-lg sm:h-10 sm:w-[125px]">
          {challenge ? (
            // A raster PNG is used so the answer never exists as readable DOM
            // text; the markup only carries an image payload.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={challenge.image}
              alt="Kode verifikasi anti-bot"
              draggable={false}
              className="block h-full w-full select-none object-cover"
            />
          ) : null}

          {(loading || failed || !challenge) && (
            <div className="absolute inset-0 grid place-items-center bg-surface-2/85">
              {failed ? (
                <AlertCircle className="h-4 w-4 text-rose-500" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
              )}
            </div>
          )}
        </div>

        <input
          id={answerName}
          name={answerName}
          required
          maxLength={8}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="text"
          aria-describedby={`${answerName}-hint`}
          placeholder="Ketik kode"
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-mono uppercase tracking-[0.28em] text-fg outline-none placeholder:font-sans placeholder:text-xs placeholder:normal-case placeholder:tracking-normal placeholder:text-muted/70"
          disabled={loading}
        />

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Ganti kode verifikasi"
          title="Ganti kode"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface text-muted transition-colors hover:border-accent/40 hover:text-fg disabled:opacity-50"
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
        </button>
      </div>

      {challenge && <input type="hidden" name={tokenName} value={challenge.token} />}

      <p id={`${answerName}-hint`} className="text-[10.5px] leading-snug text-muted">
        Tidak terbaca? Ketuk ikon ganti.
      </p>
    </div>
  );
}