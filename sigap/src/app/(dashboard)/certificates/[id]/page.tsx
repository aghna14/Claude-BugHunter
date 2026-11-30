import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FileSignature,
  QrCode,
  ShieldCheck,
  Timer,
  UserRound,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canManage, requireUser } from "@/lib/auth";
import { cn, daysUntil, formatDate, formatDateTime } from "@/lib/utils";
import { getTteConfig, tteReadiness } from "@/lib/tte";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { CopyButton } from "@/components/copy-button";
import { Modal } from "@/components/modal";
import { revokeCertificate } from "@/app/actions/certificates";
import { signCertificate } from "@/app/actions/tte";

export default async function CertificateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const cert = await prisma.certificate.findUnique({
    where: { id },
    include: { application: { include: { opd: true } }, issuedBy: true },
  });
  if (!cert) notFound();
  if (user.role === "OPD" && cert.application.opdId !== user.opdId) notFound();

  const days = daysUntil(cert.expiresAt);
  const valid = cert.status === "ACTIVE" && days >= 0;
  const tteCheck = tteReadiness(await getTteConfig());
  const tteSigned = Boolean(cert.tteSignedAt);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const embed = `<a href="${appUrl}/verify/${cert.code}" target="_blank" rel="noopener">\n  <img src="${appUrl}/api/watermark/${cert.code}?format=png" width="260" alt="Terverifikasi LINMAS — Diskominfo Ciamis" />\n</a>`;
  const qrUrl = `${appUrl}/verify/${cert.code}`;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
        <Link href="/certificates" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Sertifikat
        </Link>
        <span className="text-muted/40">/</span>
        <span className="font-mono text-fg">{cert.code}</span>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/20">
            <Award className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Sertifikat Keamanan</h1>
              <span
                className={cn(
                  "badge",
                  valid ? "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400" : "bg-rose-500/10 text-rose-500 ring-rose-500/20",
                )}
              >
                {valid ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                {valid ? "Aktif" : cert.status === "REVOKED" ? "Dicabut" : "Kedaluwarsa"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              <Link href={`/applications/${cert.applicationId}`} className="font-medium text-accent hover:underline">{cert.application.name}</Link>{" "}
              · {cert.application.opd.name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/verify/${cert.code}`} target="_blank" className="btn-outline">
            <ExternalLink className="h-4 w-4" /> Verifikasi Publik
          </a>
          <a href={`/api/certificates/${cert.code}/pdf?download=1`} className="btn-primary">
            <Download className="h-4 w-4" /> Unduh Sertifikat
          </a>
          <a href={`/api/watermark/${cert.code}?format=png&download=1`} className="btn-outline">
            <Download className="h-4 w-4" /> Unduh Watermark
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold">Pratinjau Watermark</h2>
                <p className="text-xs text-muted">Gambar resmi untuk dipasang di website aplikasi OPD.</p>
              </div>
              <div className="flex gap-2">
                <a href={`/api/watermark/${cert.code}?format=svg&download=1`} className="btn-outline btn-sm">SVG</a>
                <a href={`/api/watermark/${cert.code}?format=png&download=1`} className="btn-outline btn-sm">PNG</a>
              </div>
            </div>
            <div className="bg-[#070911] p-6 sm:p-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/watermark/${cert.code}?format=png`} alt={`Watermark ${cert.code}`} className="mx-auto w-full max-w-2xl rounded-2xl" />
            </div>
            <div className="grid gap-4 border-t border-line p-5 sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Kode sertifikat</p>
                <p className="mt-0.5 font-mono text-xs font-semibold">{cert.code}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Diterbitkan</p>
                <p className="mt-0.5 text-xs font-semibold">{formatDate(cert.issuedAt)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Berlaku hingga</p>
                <p className="mt-0.5 text-xs font-semibold">{formatDate(cert.expiresAt)}</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <FileCode2 className="h-4 w-4 text-accent" /> Kode Semat (Embed)
              </h2>
              <CopyButton text={embed} label="Salin kode" />
            </div>
            <p className="mb-3 text-xs text-muted">
              Tempelkan kode berikut pada bagian footer website OPD. Watermark akan otomatis menampilkan status sertifikat terkini.
            </p>
            <pre className="overflow-x-auto rounded-xl border border-line bg-surface-2 p-4 font-mono text-[11px] leading-relaxed text-muted">
              <code>{embed}</code>
            </pre>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <QrCode className="h-4 w-4 text-accent" /> Tautan Verifikasi
            </h2>
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="break-all font-mono text-[11px] text-muted">{qrUrl}</span>
              <CopyButton text={qrUrl} label="Salin tautan" />
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              QR pada watermark mengarah ke tautan ini. Halaman verifikasi dapat diakses publik tanpa login.
            </p>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Detail Sertifikat</h2>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <dl className="space-y-3 text-xs">
              {[
                { label: "Kode", value: <span className="font-mono">{cert.code}</span> },
                { label: "Aplikasi", value: <Link href={`/applications/${cert.applicationId}`} className="text-accent hover:underline">{cert.application.name}</Link> },
                { label: "Perangkat daerah", value: cert.application.opd.name },
                { label: "Diterbitkan", value: formatDate(cert.issuedAt, "d MMM yyyy") },
                { label: "Kedaluwarsa", value: formatDate(cert.expiresAt, "d MMM yyyy") },
                { label: "Sisa masa berlaku", value: days >= 0 ? `${days} hari` : "Kedaluwarsa" },
                { label: "Verifikasi publik", value: `${cert.verificationCount} kali` },
                { label: "Diterbitkan oleh", value: cert.issuedBy?.name ?? "Diskominfo" },
                {
                  label: "Tanda tangan elektronik",
                  value: tteSigned ? (
                    <span className="text-emerald-600 dark:text-emerald-400">Ditandatangani</span>
                  ) : (
                    <span className="text-muted">Belum</span>
                  ),
                },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="text-right font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface-2/50 p-3">
              <Timer className="h-4 w-4 text-muted" />
              <p className="text-[10px] leading-relaxed text-muted">
                {valid
                  ? `Sertifikat berlaku hingga ${formatDate(cert.expiresAt)}. Ajukan re-asesmen sebelum kedaluwarsa.`
                  : "Sertifikat tidak lagi berlaku. Ajukan asesmen ulang untuk memperbarui sertifikasi."}
              </p>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Aplikasi</h2>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg text-white" style={{ background: cert.application.opd.color }}>
                <Building2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{cert.application.name}</p>
                <p className="truncate text-[10px] text-muted">{cert.application.opd.name}</p>
              </div>
            </div>
            {cert.application.url && (
              <a href={cert.application.url} target="_blank" rel="noreferrer" className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted hover:text-accent">
                {cert.application.url.replace(/^https?:\/\//, "")} <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <FileSignature className="h-4 w-4 text-accent" /> Tanda Tangan Elektronik
              </h2>
              <span
                className={cn(
                  "badge",
                  tteSigned
                    ? "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400"
                    : "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400",
                )}
              >
                {tteSigned ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                {tteSigned ? "Ditandatangani" : "Belum"}
              </span>
            </div>

            {tteSigned ? (
              <>
                <dl className="space-y-2.5 text-xs">
                  {[
                    { label: "Penyelenggara", value: cert.tteProvider ?? "—" },
                    { label: "Penanda tangan", value: cert.tteSignerName ?? "—" },
                    { label: "Waktu", value: cert.tteSignedAt ? formatDateTime(cert.tteSignedAt) : "—" },
                    ...(cert.tteCertificateId
                      ? [{ label: "ID sertifikat", value: cert.tteCertificateId }]
                      : []),
                    ...(cert.tteSignedByName
                      ? [{ label: "Ditandatangani oleh", value: cert.tteSignedByName }]
                      : []),
                  ].map((row) => (
                    <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
                      <dt className="shrink-0 text-muted">{row.label}</dt>
                      <dd className="break-words text-right font-medium text-fg">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                {cert.tteDocumentHash && (
                  <div className="mt-3 rounded-lg border border-line bg-surface-2/50 p-2.5">
                    <p className="text-[9px] uppercase tracking-wider text-muted">Sidik jari dokumen</p>
                    <p className="mt-0.5 break-all font-mono text-[10px] text-muted">{cert.tteDocumentHash}</p>
                  </div>
                )}
                <a href={`/api/certificates/${cert.code}/pdf?download=1`} className="btn-outline mt-3 w-full">
                  <Download className="h-4 w-4" /> Unduh PDF Bertanda Tangan
                </a>
              </>
            ) : (
              <>
                <p className="text-[11px] leading-relaxed text-muted">
                  Dokumen sertifikat belum ditandatangani secara elektronik. Unduhan saat ini berupa PDF biasa tanpa TTE.
                </p>
                {canManage(user.role) ? (
                  tteCheck.ready ? (
                    <form action={signCertificate} className="mt-3 space-y-2">
                      <input type="hidden" name="id" value={cert.id} />
                      <label className="label">Passphrase TTE</label>
                      <input
                        name="passphrase"
                        type="password"
                        className="input text-xs"
                        placeholder="Passphrase sertifikat elektronik"
                        autoComplete="new-password"
                        required
                      />
                      <p className="text-[10px] leading-relaxed text-muted">
                        Passphrase diteruskan ke gateway TTE dan tidak disimpan di basis data.
                      </p>
                      <ConfirmSubmit
                        message="Tandatangani dokumen sertifikat ini secara elektronik?"
                        className="btn-primary w-full"
                      >
                        <FileSignature className="h-4 w-4" /> Tandatangani Sekarang
                      </ConfirmSubmit>
                    </form>
                  ) : (
                    <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[10.5px] leading-relaxed text-muted">
                      <p className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" /> TTE belum siap
                      </p>
                      <p className="mt-1">Lengkapi konfigurasi: {tteCheck.missing.join(", ")}.</p>
                      <Link href="/settings/tte" className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline">
                        Buka Konfigurasi TTE <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  )
                ) : (
                  <p className="mt-3 text-[10px] text-muted">
                    Tanda tangan elektronik dilakukan oleh administrator Diskominfo.
                  </p>
                )}
              </>
            )}
          </div>

          {cert.status === "REVOKED" && cert.notes && (
            <div className="card border-l-2 border-l-rose-500/60 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-500"><AlertTriangle className="h-4 w-4" /> Alasan Pencabutan</h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">{cert.notes}</p>
            </div>
          )}

          {canManage(user.role) && cert.status === "ACTIVE" && (
            <div className="card p-5">
              <h2 className="text-sm font-semibold">Cabut Sertifikat</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Pencabutan akan menonaktifkan watermark dan menangguhkan status aplikasi.
              </p>
              <Modal
                title="Cabut sertifikat?"
                description="Tindakan ini akan menandai sertifikat tidak berlaku."
                trigger={<button className="btn-danger mt-3 w-full"><XCircle className="h-4 w-4" /> Cabut Sertifikat</button>}
              >
                <form action={revokeCertificate} className="space-y-4">
                  <input type="hidden" name="id" value={cert.id} />
                  <div>
                    <label className="label">Alasan pencabutan</label>
                    <textarea name="reason" rows={3} className="input resize-none" placeholder="Contoh: Ditemukan kerentanan kritis setelah sertifikasi." required />
                  </div>
                  <div className="flex justify-end">
                    <ConfirmSubmit message="Yakin ingin mencabut sertifikat ini?" className="btn-danger">
                      <XCircle className="h-4 w-4" /> Cabut permanen
                    </ConfirmSubmit>
                  </div>
                </form>
              </Modal>
            </div>
          )}

          <div className="card p-5">
            <h2 className="mb-2 text-sm font-semibold">Catatan</h2>
            <p className="text-[11px] leading-relaxed text-muted">{cert.notes || "Tidak ada catatan tambahan."}</p>
            <div className="mt-3 flex items-center gap-2 text-[10px] text-muted/70">
              <CalendarDays className="h-3 w-3" /> Diperbarui {formatDate(cert.updatedAt, "d MMM yyyy")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}