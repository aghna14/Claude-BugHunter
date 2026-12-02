"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const LENGTH = 6;

type OtpInputProps = {
  /** Form field name so the value is submitted with the surrounding form. */
  name: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Receives the current digits (empty slots omitted) whenever they change. */
  onChange?: (code: string) => void;
  className?: string;
  /** Larger boxes for the login OTP step. */
  size?: "default" | "lg";
};

/**
 * Six single-digit boxes backed by one hidden input. Handles typing,
 * backspace, arrow keys and pasting a full code, which is the expected
 * authenticator-app workflow on both desktop and mobile.
 */
export function OtpInput({
  name,
  disabled,
  autoFocus,
  onChange,
  className,
  size = "default",
}: OtpInputProps) {
  const [slots, setSlots] = useState<string[]>(() => Array<string>(LENGTH).fill(""));
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const code = slots.join("");

  useEffect(() => {
    onChange?.(code);
  }, [code, onChange]);

  useEffect(() => {
    if (!autoFocus) return;
    refs.current[0]?.focus();
  }, [autoFocus]);

  const focusAt = (index: number) => {
    const target = refs.current[index];
    if (target) {
      target.focus();
      target.select();
    }
  };

  const commit = (next: string[]) => {
    setSlots(next);
    return next.join("");
  };

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      const next = [...slots];
      next[index] = "";
      commit(next);
      return;
    }

    const next = [...slots];
    let cursor = index;
    for (const digit of digits) {
      if (cursor >= LENGTH) break;
      next[cursor] = digit;
      cursor += 1;
    }
    commit(next);
    focusAt(Math.min(cursor, LENGTH - 1));
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...slots];
      if (next[index]) {
        next[index] = "";
        commit(next);
      } else if (index > 0) {
        next[index - 1] = "";
        commit(next);
        focusAt(index - 1);
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusAt(index - 1);
    }
    if (event.key === "ArrowRight" && index < LENGTH - 1) {
      event.preventDefault();
      focusAt(index + 1);
    }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();
    const next = [...slots];
    let cursor = index;
    for (const digit of pasted) {
      if (cursor >= LENGTH) break;
      next[cursor] = digit;
      cursor += 1;
    }
    commit(next);
    focusAt(Math.min(cursor, LENGTH - 1));
  };

  return (
    <div className={cn("grid grid-cols-6 gap-2", className)} role="group" aria-label="Kode verifikasi 6 digit">
      <input type="hidden" name={name} value={code} />
      {slots.map((value, index) => (
        <input
          // oxlint-disable-next-line react/no-array-index-key -- fixed-length digit slots
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          value={value}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          disabled={disabled}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1}`}
          className={cn(
            "w-full rounded-xl border border-line bg-surface text-center font-semibold tabular-nums text-fg",
            "outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20",
            "disabled:cursor-not-allowed disabled:opacity-60",
            size === "lg" ? "h-12 text-lg sm:h-14 sm:text-xl" : "h-11 text-base",
          )}
          type="text"
        />
      ))}
    </div>
  );
}