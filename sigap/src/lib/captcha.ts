/**
 * Random, server-verified CAPTCHA used on the public entry points (login and
 * OPD account request), including their in-room modals on the landing page.
 *
 * Security properties:
 * - The challenge answer never leaves the server in clear text. The signed
 *   token only carries a keyed hash of the answer, and the challenge itself is
 *   delivered as a raster PNG — never as DOM text — so a bot cannot read the
 *   code by inspecting the markup.
 * - Verification is 100% server-side: omitting the fields, editing the token or
 *   replaying an expired token fails closed.
 * - The image is drawn with cryptographically secure randomness from a compact
 *   built-in bitmap font, so no system font or extra image library is needed.
 * - A short TTL plus a per-IP failure throttle keep guessing impractical.
 *
 * This module is server-only and must never be imported into a client bundle.
 */

import "server-only";

import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { getSessionSecret } from "@/lib/session";

/** Unambiguous alphabet: no I, O, 0 or 1 to keep the image easy to read. */
const CAPTCHA_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CAPTCHA_LENGTH = 5;
const CAPTCHA_TTL_SECONDS = 10 * 60;

const IMAGE_WIDTH = 200;
const IMAGE_HEIGHT = 64;
const GLYPH_SCALE = 5;
const GLYPH_SPACING = 36;

/** Dedicated HMAC key derived from the session secret. */
const CAPTCHA_KEY = createHash("sha256")
  .update(Buffer.from(getSessionSecret()))
  .update("linmas-captcha-v1")
  .digest();

/* -------------------------------------------------------------------------- */
/* 5x7 bitmap font (only the characters used by CAPTCHA_ALPHABET)              */
/* -------------------------------------------------------------------------- */

const GLYPHS: Record<string, readonly string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

/* -------------------------------------------------------------------------- */
/* Answer hashing                                                              */
/* -------------------------------------------------------------------------- */

function normalizeAnswer(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function answerDigest(nonce: string, answer: string): string {
  return createHmac("sha256", CAPTCHA_KEY)
    .update(nonce)
    .update(":")
    .update(normalizeAnswer(answer))
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

function randomCode(): string {
  let code = "";
  for (let i = 0; i < CAPTCHA_LENGTH; i += 1) {
    code += CAPTCHA_ALPHABET[randomInt(0, CAPTCHA_ALPHABET.length)];
  }
  return code;
}

/* -------------------------------------------------------------------------- */
/* Raster rendering                                                            */
/* -------------------------------------------------------------------------- */

type RGB = readonly [number, number, number];

const GLYPH_COLORS: readonly RGB[] = [
  [226, 232, 240], // slate-200
  [199, 210, 254], // indigo-200
  [165, 180, 252], // indigo-300
  [110, 231, 183], // emerald-300
  [253, 230, 138], // amber-200
];

function drawCaptchaRaw(code: string): Buffer {
  const pixels = Buffer.alloc(IMAGE_WIDTH * IMAGE_HEIGHT * 4);

  // Dark navy gradient background (works on both light and dark cards).
  const top: RGB = [15, 23, 42];
  const bottom: RGB = [30, 27, 75];
  for (let y = 0; y < IMAGE_HEIGHT; y += 1) {
    const t = y / (IMAGE_HEIGHT - 1);
    const r = Math.round(top[0] + (bottom[0] - top[0]) * t);
    const g = Math.round(top[1] + (bottom[1] - top[1]) * t);
    const b = Math.round(top[2] + (bottom[2] - top[2]) * t);
    for (let x = 0; x < IMAGE_WIDTH; x += 1) {
      const i = (y * IMAGE_WIDTH + x) * 4;
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = 255;
    }
  }

  const blend = (x: number, y: number, color: RGB, alpha: number) => {
    if (x < 0 || x >= IMAGE_WIDTH || y < 0 || y >= IMAGE_HEIGHT) return;
    const a = Math.max(0, Math.min(1, alpha));
    const i = (y * IMAGE_WIDTH + x) * 4;
    pixels[i] = Math.round(pixels[i] * (1 - a) + color[0] * a);
    pixels[i + 1] = Math.round(pixels[i + 1] * (1 - a) + color[1] * a);
    pixels[i + 2] = Math.round(pixels[i + 2] * (1 - a) + color[2] * a);
    pixels[i + 3] = 255;
  };

  const fillRect = (x0: number, y0: number, w: number, h: number, color: RGB) => {
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) blend(x, y, color, 1);
    }
  };

  const line = (x0: number, y0: number, x1: number, y1: number, color: RGB, alpha: number) => {
    let x = x0;
    let y = y0;
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      blend(x, y, color, alpha);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  };

  // Background noise (behind the glyphs).
  for (let i = 0; i < 5; i += 1) {
    line(
      randomInt(0, IMAGE_WIDTH),
      randomInt(0, IMAGE_HEIGHT),
      randomInt(0, IMAGE_WIDTH),
      randomInt(0, IMAGE_HEIGHT),
      [129, 140, 248],
      0.28,
    );
  }
  for (let i = 0; i < 44; i += 1) {
    const cx = randomInt(0, IMAGE_WIDTH);
    const cy = randomInt(0, IMAGE_HEIGHT);
    const radius = randomInt(1, 3);
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (dx * dx + dy * dy <= radius * radius) {
          blend(cx + dx, cy + dy, [148, 163, 184], 0.24);
        }
      }
    }
  }

  // Glyphs, each with a slight shear and random baseline.
  const startX = 16;
  code.split("").forEach((char, index) => {
    const glyph = GLYPHS[char];
    if (!glyph) return;
    const originX = startX + index * GLYPH_SPACING + randomInt(-2, 3);
    const originY = 15 + randomInt(-3, 4);
    const color = GLYPH_COLORS[randomInt(0, GLYPH_COLORS.length)];
    const shear = (randomInt(-100, 101) / 100) * 1.1;

    glyph.forEach((row, rowIndex) => {
      const shift = Math.round((rowIndex - 3) * shear);
      row.split("").forEach((bit, colIndex) => {
        if (bit !== "1") return;
        fillRect(
          originX + colIndex * GLYPH_SCALE + shift,
          originY + rowIndex * GLYPH_SCALE,
          GLYPH_SCALE,
          GLYPH_SCALE,
          color,
        );
      });
    });
  });

  // A faint strike-through for extra distortion.
  const strikeY = randomInt(28, 40);
  line(10, strikeY, IMAGE_WIDTH - 10, strikeY + randomInt(-4, 5), [129, 140, 248], 0.4);

  return pixels;
}

async function renderCaptchaImage(code: string): Promise<string> {
  const raw = drawCaptchaRaw(code);
  const png = await sharp(raw, {
    raw: { width: IMAGE_WIDTH, height: IMAGE_HEIGHT, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();

  return `data:image/png;base64,${png.toString("base64")}`;
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                  */
/* -------------------------------------------------------------------------- */

export type IssuedCaptcha = { token: string; image: string };

/** Creates a fresh challenge: a signed token plus the PNG to show the user. */
export async function issueCaptcha(): Promise<IssuedCaptcha> {
  const code = randomCode();
  const nonce = randomBytes(16).toString("hex");

  const token = await new SignJWT({ p: "captcha", n: nonce, h: answerDigest(nonce, code) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${CAPTCHA_TTL_SECONDS / 60}m`)
    .sign(getSessionSecret());

  const image = await renderCaptchaImage(code);
  return { token, image };
}

async function readCaptchaToken(token: string): Promise<{ nonce: string; hash: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (
      payload.p !== "captcha" ||
      typeof payload.n !== "string" ||
      typeof payload.h !== "string"
    ) {
      return null;
    }
    return { nonce: payload.n, hash: payload.h };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Per-IP failure throttle                                                     */
/* -------------------------------------------------------------------------- */

const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 12;
const failureIdentifier = (ip: string) => `captcha:${ip}`;

type Gate = { blocked: false } | { blocked: true; retryAfterMin: number };

async function checkCaptchaGate(ip: string): Promise<Gate> {
  const identifier = failureIdentifier(ip);
  const since = new Date(Date.now() - FAILURE_WINDOW_MS);
  const failures = await prisma.loginAttempt.count({
    where: { identifier, success: false, createdAt: { gte: since } },
  });
  if (failures < MAX_FAILURES) return { blocked: false };

  const last = await prisma.loginAttempt.findFirst({
    where: { identifier, success: false },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const retryAfterMin = Math.max(
    1,
    Math.ceil(((last?.createdAt.getTime() ?? Date.now()) + FAILURE_WINDOW_MS - Date.now()) / 60000),
  );
  return { blocked: true, retryAfterMin };
}

async function recordCaptchaFailure(ip: string): Promise<void> {
  await prisma.loginAttempt.create({
    data: { identifier: failureIdentifier(ip), ip, success: false },
  });
  // Retention prune, scoped to captcha rows only so login history is untouched.
  await prisma.loginAttempt.deleteMany({
    where: {
      identifier: { startsWith: "captcha:" },
      createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  });
}

async function clearCaptchaFailures(ip: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({
    where: { identifier: failureIdentifier(ip), success: false },
  });
}

export type CaptchaCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "throttled"; retryAfterMin: number };

/**
 * Verifies a submitted answer against the signed token. Must be called from a
 * server action; a missing/invalid token is treated as a failure (fail closed).
 */
export async function verifyCaptcha(
  token: string,
  answer: string,
  ip: string,
): Promise<CaptchaCheck> {
  const gate = await checkCaptchaGate(ip);
  if (gate.blocked) return { ok: false, reason: "throttled", retryAfterMin: gate.retryAfterMin };

  const parsed = await readCaptchaToken(token);
  const normalized = normalizeAnswer(answer);
  const matches =
    Boolean(parsed) &&
    normalized.length > 0 &&
    safeEqualHex(parsed!.hash, answerDigest(parsed!.nonce, normalized));

  if (!matches) {
    await recordCaptchaFailure(ip);
    return { ok: false, reason: "invalid" };
  }

  await clearCaptchaFailures(ip);
  return { ok: true };
}