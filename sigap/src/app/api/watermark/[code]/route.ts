import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import sharp from "sharp";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Diskominfo Ciamis logo from `public/kominfocms.png`, trimmed of its transparent
 * padding and returned as a data URL plus its real aspect ratio. The badge SVG
 * is rasterised in-process, so the artwork must be embedded inline — librsvg
 * cannot fetch external files while rendering. The trimmed result is cached
 * against the file's mtime/size, so replacing the PNG is picked up immediately.
 */
type Logo = { url: string; ratio: number };
let logoCache: { key: string; value: Logo | null } | null = null;

async function diskominfoLogo(): Promise<Logo | null> {
  const file = path.join(process.cwd(), "public", "kominfocms.png");
  try {
    const { mtimeMs, size } = await stat(file);
    const key = `${mtimeMs}:${size}`;
    if (logoCache?.key === key) return logoCache.value;

    const trimmed = await sharp(await readFile(file)).trim({ threshold: 10 }).png().toBuffer();
    const meta = await sharp(trimmed).metadata();
    const ratio = meta.width && meta.height ? meta.width / meta.height : 1;
    const value: Logo = {
      url: `data:image/png;base64,${trimmed.toString("base64")}`,
      ratio,
    };
    logoCache = { key, value };
    return value;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const format = req.nextUrl.searchParams.get("format") === "svg" ? "svg" : "png";
  const download = req.nextUrl.searchParams.get("download") === "1";
  const base = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  const cert = await prisma.certificate.findUnique({
    where: { code },
    include: { application: { include: { opd: true } } },
  });

  if (!cert) {
    return NextResponse.json({ error: "Sertifikat tidak ditemukan" }, { status: 404 });
  }

  const expired = cert.expiresAt.getTime() < Date.now();
  const valid = cert.status === "ACTIVE" && !expired;
  const qrTarget = `${base}/verify/${cert.code}`;
  const qr = await QRCode.toDataURL(qrTarget, {
    margin: 0,
    width: 328,
    errorCorrectionLevel: "M",
    color: { dark: "#0b1020", light: "#ffffff" },
  });

  // Valid certificates keep the official registration-badge palette; an expired
  // or revoked one switches to red as an unmistakable signal while still being
  // fully readable and scannable.
  const accent = valid ? "#0a5099" : "#c0262c";
  const logo = await diskominfoLogo();
  const LOGO_BOX = 148; // visible logo height in viewBox units
  const logoW = logo ? Math.min(178, LOGO_BOX * logo.ratio) : 0;
  const logoH = logo ? logoW / logo.ratio : 0;
  const logoSvg = logo
    ? `<image href="${logo.url}" x="40" y="${(136 - logoH / 2).toFixed(1)}" width="${logoW.toFixed(1)}" height="${logoH.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`
    : "";

  // Transparent badge: only the rounded frame, logo, text and QR panel are
  // painted, so the watermark composites cleanly over any page background.
  // All three blocks share the same vertical centre (y = 136).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="918" height="272" viewBox="0 0 918 272" role="img" aria-label="Aplikasi ini telah lolos uji kerentanan oleh Diskominfo — ${esc(cert.code)}${valid ? "" : " (kedaluwarsa)"}">
  <rect x="15.5" y="14.5" width="888" height="244" rx="22" fill="none" stroke="${accent}" stroke-width="11"/>

  ${logoSvg}

  <text x="236" y="87" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" fill="${accent}">APLIKASI INI TELAH LOLOS UJI</text>
  <text x="236" y="118" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" fill="${accent}">KERENTANAN OLEH DISKOMINFO</text>
  <text x="236" y="171" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="${accent}">NOMOR : <tspan font-weight="800">${esc(cert.code)}</tspan></text>
  <text x="236" y="203" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#6b7280">Berlaku hingga ${esc(formatDate(cert.expiresAt))}</text>

  <rect x="670" y="44" width="184" height="184" rx="6" fill="#ffffff"/>
  <image href="${qr}" x="686" y="60" width="152" height="152" preserveAspectRatio="xMidYMid meet"/>
</svg>`;

  if (format === "svg") {
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        ...(download ? { "Content-Disposition": `attachment; filename="watermark-${cert.code}.svg"` } : {}),
      },
    });
  }

  // Render above 1x so the badge stays crisp when scaled down into a footer
  // (and remains sharp if a page displays it larger).
  const png = await sharp(Buffer.from(svg), { density: 108 }).png().toBuffer();
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=300",
      ...(download ? { "Content-Disposition": `attachment; filename="watermark-${cert.code}.png"` } : {}),
    },
  });
}