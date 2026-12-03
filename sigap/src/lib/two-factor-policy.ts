/**
 * Two-factor policy.
 *
 * Privileged roles must use two-factor authentication. Keeping the rule in one
 * place means the login flow, the session guard and the settings UI all agree on
 * who is required to enrol, so they can never drift apart.
 *
 * This module is intentionally dependency-free (no `server-only`, no Node
 * built-ins) so it can be imported from anywhere, including lightweight checks.
 */

/** Roles that must always have 2FA enabled before a session is granted. */
export const TWO_FACTOR_REQUIRED_ROLES = ["SUPER_ADMIN", "ADMIN", "AUDITOR"] as const;

/** True when the given role is required to use 2FA. */
export function isTwoFactorRequired(role: string): boolean {
  return (TWO_FACTOR_REQUIRED_ROLES as readonly string[]).includes(role);
}

/** True when the account still has to complete mandatory enrolment. */
export function needsTwoFactorEnrollment(user: {
  role: string;
  twoFactorEnabled: boolean;
}): boolean {
  return isTwoFactorRequired(user.role) && !user.twoFactorEnabled;
}
