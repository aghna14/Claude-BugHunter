import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Globe,
  Lock,
  QrCode,
  ShieldCheck,
  ShieldX,
  Sparkles,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";
import { LogoMark } from "@/components/brand";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return {
    title: `Verifikasi ${code}`,
    description: "Verifikasi keaslian sertifikat keamanan aplikasi Pemerintah Kabupaten Ciamis.",
  };
}

export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const cert = await prisma.certificate.findUnique({
    where: { code },
    include: { application: { include: { opd: true } } },
  });

  const now = Date.now();
  const valid = cert ? cert.status === "ACTIVE" && cert.expiresAt.getTime() >= now : false;

  if (cert && valid) {
    await prisma.certificate.update({ where: { id: cert.id }, data: { verificationCount: { increment: 1 } } });
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060810]">
      <div className="absolute inset-0 bg-mesh opacity-70" />
      <div className="absolute inset-0 bg-grid opacity-[0.16]" />
      <div className="absolute left-1/2 top-0 h-64 w-[600px] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-[120px]" />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark className="h-9 w-9" />
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-white">LINMAS Ciamis</p>
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/35">Verifikasi Sertifikat</p>
            </div>
          </Link>
          <a
            href="https://ciamiskab.go.id"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-white/60 transition-colors hover:text-white sm:flex"
          >
            ciamiskab.go.id <ArrowUpRight className="h-3 w-3" />
          </a>
        </header>

        <div className="flex-1">
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] shadow-2xl backdrop-blur-xl">
            {!cert ? (
              <div className="px-6 py-14 text-center sm:px-12">
                <div className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-full border border-rose-500/30 bg-rose-500/10">
                  <ShieldX className="h-9 w-9 text-rose-400" />
                </div>
                <h1 className="text-2xl font-bold text-white">Sertifikat tidak ditemukan</h1>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-white/50">
                  Kode <span className="font-mono text-rose-300">{code}</span> tidak terdaftar dalam basis data sertifikasi
                  Diskominfo Kabupaten Ciamis.
                </p>
                <div className="mx-auto mt-6 max-w-md rounded-xl border border-white/10 bg-white/5 p-4 text-left">
                  <p className="text-xs font-semibold text-white/80">Apa yang harus dilakukan?</p>
                  <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-white/45">
                    <li>• Periksa kembali alamat tautan atau kode QR yang Anda pindai.</li>
                    <li>• Pastikan sertifikat diterbitkan oleh Diskominfo Kabupaten Ciamis.</li>
                    <li>• Hubungi diskominfo@ciamiskab.go.id jika Anda yakin ini kesalahan.</li>
                  </ul>
                </div>
              </div>
            ) : (
              <>
                <div className="border-b border-white/10 px-6 py-10 text-center sm:px-12">
                  <div className="relative mx-auto mb-5 h-20 w-20">
                    <span className={`absolute inset-0 animate-ping rounded-full ${valid ? "bg-emerald-500/20" : "bg-rose-500/20"}`} />
                    <div
                      className={`relative grid h-20 w-20 place-items-center rounded-full border ${valid ? "border-emerald-500/30 bg-emerald-500/10" : "border-rose-500/30 bg-rose-500/10"}`}
                    >
                      {valid ? <ShieldCheck className="h-9 w-9 text-emerald-400" /> : <ShieldX className="h-9 w-9 text-rose-400" />}
                    </div>
                  </div>
                  <p className={`mb-2 text-[10px] font-bold uppercase tracking-[0.2em] ${valid ? "text-emerald-400" : "text-rose-400"}`}>
                    {valid ? "Sertifikat Terverifikasi" : "Sertifikat Tidak Berlaku"}
                  </p>
                  <h1 className="text-balance text-2xl font-bold text-white sm:text-3xl">{cert.application.name}</h1>
                  <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm text-white/50">
                    <Building2 className="h-3.5 w-3.5" /> {cert.application.opd.name}
                  </p>
                  <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/60">
                    <Award className="h-3.5 w-3.5 text-amber-300" />
                    <span className="font-mono">{cert.code}</span>
                  </div>
                </div>

                <div className="bg-[#070911] px-6 py-8 sm:px-10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/watermark/${cert.code}?format=svg`} alt={`Watermark ${cert.code}`} className="mx-auto w-full max-w-xl rounded-xl" />
                </div>

                <div className="grid grid-cols-2 gap-px border-y border-white/10 bg-white/10 sm:grid-cols-4">
                  {[
                    { label: "Diterbitkan", value: formatDate(cert.issuedAt), icon: CalendarCheck },
                    { label: "Berlaku hingga", value: formatDate(cert.expiresAt), icon: Lock },
                    { label: "Status", value: valid ? "Aktif" : cert.status === "REVOKED" ? "Dicabut" : "Kedaluwarsa", icon: valid ? CheckCircle2 : XCircle },
                    { label: "Verifikasi", value: `${cert.verificationCount + (valid ? 1 : 0)} kali`, icon: QrCode },
                  ].map((item) => (
                    <div key={item.label} className="bg-[#0a0e1a] px-4 py-4 text-center">
                      <item.icon className={`mx-auto mb-1.5 h-4 w-4 ${valid ? "text-white/30" : "text-rose-400/60"}`} />
                      <p className="text-[9px] uppercase tracking-wider text-white/35">{item.label}</p>
                      <p className={`mt-0.5 text-xs font-semibold ${item.label === "Status" ? (valid ? "text-emerald-400" : "text-rose-400") : "text-white/85"}`}>
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="px-6 py-6 sm:px-10">
                  <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                      <p className="max-w-md text-[11px] leading-relaxed text-white/45">
                        {valid
                          ? "Aplikasi ini telah lulus asesmen keamanan sesuai standar OWASP dan memperoleh sertifikat resmi dari Dinas Komunikasi dan Informatika Kabupaten Ciamis."
                          : "Sertifikat ini tidak lagi berlaku. Status aplikasi perlu diverifikasi ulang melalui asesmen keamanan terbaru."}
                      </p>
                    </div>
                    {cert.application.url && (
                      <a
                        href={cert.application.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline btn-sm shrink-0 border-white/15 bg-white/5 text-white hover:border-white/30 hover:bg-white/10"
                      >
                        <Globe className="h-3.5 w-3.5" /> Kunjungi Aplikasi <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 sm:flex-row">
            <p className="text-center text-[10px] leading-relaxed text-white/35 sm:text-left">
              Diterbitkan oleh Dinas Komunikasi dan Informatika
              <br className="sm:hidden" /> Pemerintah Kabupaten Ciamis · LINMAS
            </p>
            <a href="mailto:diskominfo@ciamiskab.go.id" className="text-[10px] font-medium text-indigo-300 hover:underline">
              Laporkan penyalahgunaan
            </a>
          </div>
        </div>

        <footer className="mt-8 text-center text-[10px] text-white/25">
          © 2026 Diskominfo Kabupaten Ciamis — Sistem Informasi Gerbang Aplikasi &amp; Pengamanan
        </footer>
      </div>
    </div>
  );
}