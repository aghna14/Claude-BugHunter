import "server-only";

import { spawn } from "node:child_process";

export type ProcessResult = {
  /** Exit code. 127 means the executable could not be started (ENOENT). */
  code: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
};

/**
 * Run an external binary without a shell and without blocking the event loop.
 *
 * Used by the Nuclei adapter. Arguments are always an array element, never a
 * concatenated string, so user-controlled values (tags, target) cannot inject
 * shell metacharacters. Output is capped to avoid unbounded memory growth.
 */
export function runProcess(
  cmd: string,
  args: string[],
  timeoutMs: number,
  options: { env?: NodeJS.ProcessEnv; maxStdout?: number; maxStderr?: number } = {},
): Promise<ProcessResult> {
  const { env, maxStdout = 4_000_000, maxStderr = 500_000 } = options;
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (result: ProcessResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(cmd, args, {
        env: env ?? process.env,
        windowsHide: true,
        shell: false,
      });
    } catch (e) {
      resolve({ code: 127, stdout: "", stderr: (e as Error).message, timedOut: false });
      return;
    }

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* already gone */
      }
      finish({ code: 124, stdout, stderr: `${stderr}\n(timeout ${timeoutMs}ms)`, timedOut: true });
    }, timeoutMs);

    child.stdout?.on("data", (d) => {
      stdout += String(d);
      if (stdout.length > maxStdout) stdout = stdout.slice(-maxStdout);
    });
    child.stderr?.on("data", (d) => {
      stderr += String(d);
      if (stderr.length > maxStderr) stderr = stderr.slice(-maxStderr);
    });
    child.on("error", (e) => {
      // ENOENT (binary missing) surfaces here.
      finish({ code: 127, stdout, stderr: `${stderr}\n${e.message}`, timedOut: false });
    });
    child.on("close", (code) => {
      finish({ code: code ?? 1, stdout, stderr, timedOut: false });
    });
  });
}