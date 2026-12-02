"use server";

import { issueCaptcha, type IssuedCaptcha } from "@/lib/captcha";

/**
 * Server action used by the client CAPTCHA widget to fetch (or refresh) a
 * challenge. Stateless and cheap — only a signed token is generated, nothing is
 * written to the database.
 */
export async function issueCaptchaAction(): Promise<Partial<IssuedCaptcha>> {
  try {
    return await issueCaptcha();
  } catch {
    return {};
  }
}