import "server-only";

import { prisma } from "@/lib/prisma";

/** Rolling window used to count failed attempts. */
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
/** Failed attempts allowed per account within the window before a temporary lock. */
export const MAX_ACCOUNT_FAILURES = 8;
/** Failed attempts allowed per source IP within the window (covers spraying). */
export const MAX_IP_FAILURES = 25;
/** How long raw attempt rows are kept for counting/audit. */
const RETENTION_MS = 24 * 60 * 60 * 1000;

export type LoginGate =
  | { allowed: true }
  | { allowed: false; scope: "account" | "ip"; retryAfterMin: number };

const windowStart = () => new Date(Date.now() - LOGIN_WINDOW_MS);

/**
 * Decides whether a login attempt may proceed. Counts failures by account and
 * by IP over a rolling window; either bucket exceeding its limit blocks the
 * attempt.
 */
export async function checkLoginGate(identifier: string, ip: string): Promise<LoginGate> {
  const since = windowStart();
  const [accountFails, ipFails] = await Promise.all([
    prisma.loginAttempt.count({ where: { identifier, success: false, createdAt: { gte: since } } }),
    prisma.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } }),
  ]);

  const scope: "account" | "ip" | null =
    accountFails >= MAX_ACCOUNT_FAILURES ? "account" : ipFails >= MAX_IP_FAILURES ? "ip" : null;
  if (!scope) return { allowed: true };

  // Unlock time = last failure in the blocked bucket + window (rolling).
  const last = await prisma.loginAttempt.findFirst({
    where: scope === "account" ? { identifier, success: false } : { ip, success: false },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const retryAfterMin = Math.max(
    1,
    Math.ceil(((last?.createdAt.getTime() ?? Date.now()) + LOGIN_WINDOW_MS - Date.now()) / 60000),
  );
  return { allowed: false, scope, retryAfterMin };
}

/** Persists one attempt and opportunistically prunes rows past retention. */
export async function recordLoginAttempt(identifier: string, ip: string, success: boolean) {
  await prisma.loginAttempt.create({ data: { identifier, ip, success } });
  await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - RETENTION_MS) } },
  });
}

/** Clears the account-level failure counter after a successful login. */
export async function clearAccountFailures(identifier: string) {
  await prisma.loginAttempt.deleteMany({ where: { identifier, success: false } });
}

/**
 * Records a failed login (attempt row + audit log) and, when the account just
 * crossed the lock threshold, notifies the owner. Called only for failures that
 * actually reach credential verification — requests already blocked by the gate
 * are neither recorded nor logged, so they cannot extend the lock or bloat the
 * audit log.
 */
export async function recordFailedLogin(identifier: string, ip: string, userId: string | null) {
  await recordLoginAttempt(identifier, ip, false);

  await prisma.activityLog.create({
    data: {
      action: "Percobaan masuk gagal",
      detail: `${identifier} — IP ${ip}`,
      entity: "auth",
      icon: "log-in",
      userId,
    },
  });

  const gate = await checkLoginGate(identifier, ip);
  if (!gate.allowed && gate.scope === "account" && userId) {
    await prisma.notification.create({
      data: {
        userId,
        type: "warning",
        title: "Percobaan masuk gagal berulang",
        message:
          "Akun Anda menerima banyak percobaan masuk yang gagal dan sementara dikunci. Jika ini bukan Anda, segera ubah password Anda.",
      },
    });
  }

  return gate;
}
