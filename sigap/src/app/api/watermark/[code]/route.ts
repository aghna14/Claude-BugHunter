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
    width: 300,
    errorCorrectionLevel: "M",
    color: { dark: "#0b1020", light: "#ffffff" },
  });

  const checkColor = valid ? "#22c55e" : "#ef4444";
  const green = valid ? "#16a34a" : "#dc2626";
  const greenDark = valid ? "#15803d" : "#b91c1c";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="340" viewBox="0 0 960 340" role="img" aria-label="Aplikasi ini telah lolos uji kerentanan oleh Diskominfo — ${esc(cert.code)}">
  <defs>
    <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#eef4ff"/>
      <stop offset="0.4" stop-color="#fbfcff"/>
      <stop offset="0.72" stop-color="#f1ecff"/>
      <stop offset="1" stop-color="#e3daff"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#22d3ee"/>
      <stop offset="0.28" stop-color="#38bdf8"/>
      <stop offset="0.55" stop-color="#6366f1"/>
      <stop offset="0.8" stop-color="#a855f7"/>
      <stop offset="1" stop-color="#e879f9"/>
    </linearGradient>
    <linearGradient id="emblem" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2f6bff"/>
      <stop offset="0.5" stop-color="#6a4cf9"/>
      <stop offset="1" stop-color="#c026d3"/>
    </linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.02"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <filter id="neon" x="-15%" y="-30%" width="130%" height="160%">
      <feGaussianBlur stdDeviation="5.5"/>
    </filter>
    <clipPath id="cardClip">
      <rect x="30" y="26" width="900" height="286" rx="46"/>
    </clipPath>
  </defs>

  <g clip-path="url(#cardClip)">
    <rect x="30" y="26" width="900" height="286" fill="url(#card)"/>
    <polygon points="30,26 460,26 210,312 30,312" fill="url(#sheen)" opacity="0.38"/>
    <polygon points="700,26 930,26 930,140 600,312 470,312" fill="#ffffff" opacity="0.15"/>
    <path d="M300 26 L150 312" stroke="#ffffff" stroke-width="2" opacity="0.5"/>
    <path d="M660 312 L930 118" stroke="#ffffff" stroke-width="2" opacity="0.4"/>
    <path d="M560 312 L930 58" stroke="#ffffff" stroke-width="1.4" opacity="0.28"/>
  </g>

  <rect x="30" y="26" width="900" height="286" rx="46" fill="none" stroke="url(#rim)" stroke-width="5" filter="url(#neon)" opacity="0.85"/>
  <rect x="30" y="26" width="900" height="286" rx="46" fill="none" stroke="url(#rim)" stroke-width="3"/>
  <rect x="31.6" y="27.6" width="896.8" height="282.8" rx="44.4" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.2"/>

  <rect x="68" y="80" width="138" height="138" rx="40" fill="url(#emblem)"/>
  <rect x="68" y="80" width="138" height="138" rx="40" fill="url(#gloss)"/>
  <rect x="69.6" y="81.6" width="134.8" height="134.8" rx="38.4" fill="none" stroke="#ffffff" stroke-opacity="0.38" stroke-width="1.2"/>
  <path d="M12 2.6l7.4 3.1v5.1c0 4.9-3.1 8.6-7.4 10.6-4.3-2-7.4-5.7-7.4-10.6V5.7L12 2.6z" transform="translate(79.4 91.4) scale(4.8)" fill="#ffffff"/>
  <path d="M8.9 11.9l2.1 2.1 4.2-4.5" transform="translate(79.4 91.4) scale(4.8)" fill="none" stroke="#172554" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>

  <rect x="236" y="92" width="1.5" height="130" rx="0.75" fill="#c3cbdb" opacity="0.85"/>

  <text x="262" y="143" font-family="Segoe UI, Arial, sans-serif" font-size="72" font-weight="700" fill="#15224f" letter-spacing="-1">SIGAP</text>
  <rect x="500" y="95" width="142" height="44" rx="22" fill="#7c3aed"/>
  <text x="571" y="125" font-family="Segoe UI, Arial, sans-serif" font-size="21" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1">CIAMIS</text>

  <text x="262" y="200" font-family="Segoe UI, Arial, sans-serif" font-size="21" fill="#4b5563" letter-spacing="0.1">Aplikasi ini telah lolos uji kerentanan</text>

  <circle cx="282" cy="230" r="18" fill="${checkColor}"/>
  <path d="M273 230.4l5.4 5.4 10-10.6" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="306" y="243" font-family="Segoe UI, Arial, sans-serif" font-size="30" fill="${green}">oleh</text>
  <text x="376" y="243" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="700" fill="${greenDark}">Diskominfo</text>

  <rect x="704" y="64" width="188" height="188" rx="22" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
  <image href="${qr}" x="713" y="73" width="170" height="170" preserveAspectRatio="xMidYMid meet"/>

  <rect x="68" y="258" width="824" height="1" fill="#c3cbdb" opacity="0.85"/>

  <path d="M70 279l8 3.4v5.6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9v-5.6l8-3.4z" fill="none" stroke="#64748b" stroke-width="1.7" stroke-linejoin="round"/>
  <path d="M70 293l3.4 3.4 5.6-6" fill="none" stroke="#64748b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>

  <text x="94" y="291" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#475569">Sertifikat Keamanan Digital</text>
  <text x="340" y="291" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#94a3b8">|</text>
  <text x="356" y="291" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" fill="#1e293b">${esc(cert.code)}</text>
  <text x="526" y="291" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#94a3b8">|</text>
  <text x="542" y="291" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#475569">Berlaku hingga ${esc(formatDate(cert.expiresAt))}</text>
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