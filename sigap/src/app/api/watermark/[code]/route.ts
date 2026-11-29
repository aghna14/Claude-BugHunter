import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import sharp from "sharp";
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

function truncate(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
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
  const appName = truncate(cert.application.name, 34);
  const opdName = truncate(cert.application.opd.name, 46);
  const qrTarget = `${base}/verify/${cert.code}`;
  const qr = await QRCode.toDataURL(qrTarget, {
    margin: 0,
    width: 300,
    errorCorrectionLevel: "M",
    color: { dark: "#0b1020", light: "#ffffff" },
  });

  const appFont = appName.length > 28 ? 17 : appName.length > 22 ? 19 : 21;
  const statusColor = valid ? "#34d399" : "#fb7185";
  const statusBg = valid ? "#064e3b" : "#4c0519";
  const statusLabel = valid ? "SERTIFIKAT AKTIF" : expired ? "KEDALUWARSA" : "TIDAK BERLAKU";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200" viewBox="0 0 640 200" role="img" aria-label="Sertifikat keamanan ${esc(cert.code)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0e1a"/>
      <stop offset="0.55" stop-color="#0d1326"/>
      <stop offset="1" stop-color="#170f30"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366f1"/>
      <stop offset="0.6" stop-color="#8b5cf6"/>
      <stop offset="1" stop-color="#d946ef"/>
    </linearGradient>
    <clipPath id="clip">
      <rect width="640" height="200" rx="22"/>
    </clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="640" height="200" fill="url(#bg)"/>
    <circle cx="600" cy="-30" r="150" fill="#6366f1" opacity="0.16"/>
    <circle cx="470" cy="230" r="130" fill="#a855f7" opacity="0.10"/>
    <path d="M0 200 L220 0 L300 0 L80 200 Z" fill="#ffffff" opacity="0.015"/>
  </g>
  <rect x="0.75" y="0.75" width="638.5" height="198.5" rx="21.25" fill="none" stroke="#ffffff" stroke-opacity="0.12"/>

  <rect x="26" y="28" width="52" height="52" rx="14" fill="url(#accent)"/>
  <path d="M12 2.6l7.4 3.1v5.1c0 4.9-3.1 8.6-7.4 10.6-4.3-2-7.4-5.7-7.4-10.6V5.7L12 2.6z" transform="translate(32.8 34.8) scale(1.6)" fill="#ffffff"/>
  <path d="M8.9 11.9l2.1 2.1 4.2-4.5" transform="translate(32.8 34.8) scale(1.6)" fill="none" stroke="#4f46e5" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>

  <text x="92" y="47" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="700" fill="#ffffff" letter-spacing="0.4">SIGAP</text>
  <rect x="152" y="33" width="54" height="16" rx="4" fill="#6366f1" opacity="0.22"/>
  <text x="179" y="44.5" font-family="Segoe UI, Arial, sans-serif" font-size="8" font-weight="700" fill="#c7d2fe" text-anchor="middle" letter-spacing="1.4">CIAMIS</text>

  <circle cx="95" cy="63" r="3" fill="#34d399"/>
  <text x="104" y="66.5" font-family="Segoe UI, Arial, sans-serif" font-size="8.5" font-weight="600" fill="#6ee7b7" letter-spacing="1.7">TERVERIFIKASI AMAN</text>

  <rect x="336" y="34" width="128" height="22" rx="11" fill="${statusBg}" stroke="${statusColor}" stroke-opacity="0.35"/>
  <circle cx="350" cy="45" r="2.6" fill="${statusColor}"/>
  <text x="402" y="48.5" font-family="Segoe UI, Arial, sans-serif" font-size="8" font-weight="700" fill="${statusColor}" text-anchor="middle" letter-spacing="0.9">${statusLabel}</text>

  <text x="92" y="105" font-family="Segoe UI, Arial, sans-serif" font-size="${appFont}" font-weight="700" fill="#f8fafc">${esc(appName)}</text>
  <text x="92" y="126" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" fill="#94a3b8">${esc(opdName)}</text>

  <line x1="92" y1="142" x2="464" y2="142" stroke="#ffffff" stroke-opacity="0.10"/>
  <text x="92" y="161" font-family="Consolas, monospace" font-size="9.5" fill="#a5b4fc" letter-spacing="0.4">${esc(cert.code)}</text>
  <text x="92" y="178" font-family="Segoe UI, Arial, sans-serif" font-size="8.5" fill="#94a3b8">Berlaku hingga ${esc(formatDate(cert.expiresAt))} · Diterbitkan Diskominfo Kab. Ciamis</text>

  <rect x="486" y="30" width="124" height="124" rx="12" fill="#ffffff"/>
  <image href="${qr}" x="494" y="38" width="108" height="108" preserveAspectRatio="xMidYMid meet"/>
  <text x="548" y="169" font-family="Segoe UI, Arial, sans-serif" font-size="8" fill="#94a3b8" text-anchor="middle">Pindai untuk verifikasi</text>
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

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=300",
      ...(download ? { "Content-Disposition": `attachment; filename="watermark-${cert.code}.png"` } : {}),
    },
  });
}