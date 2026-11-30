import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  FileSignature,
  Fingerprint,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Save,
  Server,
  ShieldCheck,
  UserRound,
  XCircle,
} from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { getTteConfig, tteReadiness } from "@/lib/tte";
import { formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { updateTteConfig } from "@/app/actions/tte";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export default async function TteSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const ok = single(sp.ok);
  const err = single(sp.err);

  const config = await getTteConfig();
  const readiness = tteReadiness(config);
  const hasPassword = Boolean(config?.passwordSealed);

  const signerImageUrl =
    config?.signerImage && config.signerImage.byteLength > 0 && config.signerImageMime
      ? `data:${config.signerImageMime};base64,${Buffer.from(config.signerImage).toString("base64")}`
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Konfigurasi TTE"
        description="Pengaturan Tanda Tangan Elektronik (TTE) untuk dokumen sertifikat. Diisi manual oleh Super Admin."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Pengaturan", href: "/settings" },
          { label: "TTE" },
        ]}
      />

      {ok && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {ok}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <form action={updateTteConfig} className="space-y-4">
            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10">
                  <Server className="h-4 w-4 text-indigo-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Gateway TTE</h2>
                  <p className="text-xs text-muted">Alamat dan kredensial server tanda tangan elektronik.</p>
                </div>
              </div>

              <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/40">
                <input type="checkbox" name="enabled" defaultChecked={config?.enabled ?? false} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <FileSignature className="h-3.5 w-3.5 text-accent" /> Aktifkan Tanda Tangan Elektronik
                  </span>
                  <span className="mt-1 block text-[10.5px] leading-relaxed text-muted">
                    Bila aktif, administrator dapat menandatangani dokumen sertifikat dari halaman detail sertifikat. Bila nonaktif,
                    dokumen tetap dapat diunduh tanpa tanda tangan elektronik.
                  </span>
                </span>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label">Alamat server TTE</label>
                  <input
                    name="serverUrl"
                    defaultValue={config?.serverUrl ?? ""}
                    className="input font-mono text-xs"
                    placeholder="http://10.10.10.20:8080"
                    autoComplete="off"
                  />
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    URL gateway, contoh <code>http://host:port</code>. Permintaan dikirim ke <code>/api/sign/pdf</code>.
                  </p>
                </div>

                <div>
                  <label className="label">NIK penanda tangan</label>
                  <input
                    name="nik"
                    defaultValue={config?.nik ?? ""}
                    className="input font-mono text-xs"
                    placeholder="3207xxxxxxxxxxxx"
                    autoComplete="off"
                    inputMode="numeric"
                  />
                </div>

                <div>
                  <label className="label">Username gateway</label>
                  <input
                    name="username"
                    defaultValue={config?.username ?? ""}
                    className="input text-xs"
                    placeholder="linmas"
                    autoComplete="off"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="label">Password gateway</label>
                  <input
                    name="password"
                    type="password"
                    className="input text-xs"
                    placeholder={hasPassword ? "•••••••• (biarkan kosong bila tidak diubah)" : "Masukkan password gateway"}
                    autoComplete="new-password"
                  />
                  <p className="mt-1 flex items-center gap-1.5 text-[10px] leading-relaxed text-muted">
                    <Lock className="h-3 w-3" /> Password disegel (AES-256-GCM) sebelum disimpan dan tidak pernah ditampilkan kembali.
                  </p>
                </div>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/10">
                  <UserRound className="h-4 w-4 text-emerald-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Blok tanda tangan pada dokumen</h2>
                  <p className="text-xs text-muted">Nama, jabatan, dan instansi yang dicetak pada sertifikat.</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Nama penanda tangan</label>
                  <input
                    name="signerName"
                    defaultValue={config?.signerName ?? ""}
                    className="input text-xs"
                    placeholder="Nama lengkap pejabat"
                  />
                </div>
                <div>
                  <label className="label">Jabatan</label>
                  <input
                    name="signerPosition"
                    defaultValue={config?.signerPosition ?? "Kepala Dinas"}
                    className="input text-xs"
                    placeholder="Kepala Dinas"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Instansi</label>
                  <input
                    name="signerInstitution"
                    defaultValue={config?.signerInstitution ?? "Dinas Komunikasi dan Informatika Kabupaten Ciamis"}
                    className="input text-xs"
                  />
                </div>
                <div>
                  <label className="label">Nama penyelenggara sertifikat</label>
                  <input
                    name="providerName"
                    defaultValue={config?.providerName ?? "Penyelenggara Sertifikat Elektronik"}
                    className="input text-xs"
                    placeholder="Penyelenggara Sertifikat Elektronik"
                  />
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    Tercetak pada keterangan TTE di dokumen, mis. nama PSrE.
                  </p>
                </div>
                <div>
                  <label className="label">Gambar tanda tangan (PNG/JPEG)</label>
                  <input
                    name="signerImage"
                    type="file"
                    accept="image/png,image/jpeg"
                    className="input text-xs file:mr-2 file:rounded file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-[11px]"
                  />
                  <p className="mt-1 text-[10px] text-muted">Maksimal 512 KB. Opsional.</p>
                  {signerImageUrl && (
                    <label className="mt-2 flex items-center gap-2 text-[10.5px] text-muted">
                      <input type="checkbox" name="removeSignerImage" className="h-3.5 w-3.5" />
                      Hapus gambar tanda tangan saat ini
                    </label>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] text-muted">
                  {config?.updatedAt
                    ? `Terakhir diperbarui ${formatDateTime(config.updatedAt)}${config.updatedByName ? ` oleh ${config.updatedByName}` : ""}.`
                    : "Konfigurasi belum pernah disimpan."}
                </p>
                <button type="submit" className="btn-primary shrink-0">
                  <Save className="h-4 w-4" /> Simpan Konfigurasi TTE
                </button>
              </div>
            </section>
          </form>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <section className={`card p-5 ${readiness.ready ? "border-emerald-500/30" : "border-amber-500/30"}`}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              {readiness.ready ? (
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              )}
              Status kesiapan
            </h2>
            <p className="text-[11px] leading-relaxed text-muted">
              {readiness.ready
                ? "Konfigurasi lengkap. Sertifikat dapat ditandatangani secara elektronik."
                : "Lengkapi pengaturan berikut sebelum TTE dapat digunakan:"}
            </p>
            {readiness.ready ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                <BadgeCheck className="h-3.5 w-3.5" /> Siap digunakan
              </div>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {readiness.missing.map((item) => (
                  <li key={item} className="flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                    <XCircle className="mt-0.5 h-3 w-3 shrink-0" /> {item}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {signerImageUrl && (
            <section className="card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <ImageIcon className="h-4 w-4 text-accent" /> Pratinjau tanda tangan
              </h2>
              <div className="grid place-items-center rounded-xl border border-line bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signerImageUrl} alt="Pratinjau gambar tanda tangan" className="max-h-24 w-auto" />
              </div>
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Fingerprint className="h-4 w-4 text-accent" /> Alur TTE
            </h2>
            <ol className="space-y-2 text-[10.5px] leading-relaxed text-muted">
              <li>
                <strong className="text-fg">1.</strong> Administrator membuka detail sertifikat dan memasukkan passphrase.
              </li>
              <li>
                <strong className="text-fg">2.</strong> LINMAS membuat dokumen PDF lalu mengirimkannya ke gateway TTE.
              </li>
              <li>
                <strong className="text-fg">3.</strong> Gateway mengembalikan PDF bertanda tangan; LINMAS menyimpan byte dokumen,
                sidik jari SHA-256, dan identitas penanda tangan.
              </li>
              <li>
                <strong className="text-fg">4.</strong> Unduhan sertifikat otomatis memakai dokumen bertanda tangan tersebut.
              </li>
            </ol>
            <div className="mt-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-[10px] leading-relaxed text-muted">
              <KeyRound className="mr-1 inline h-3 w-3" /> Passphrase bersifat sementara dan tidak disimpan di basis data.
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Tautan</h2>
            <div className="space-y-2 text-[11px]">
              <Link href="/certificates" className="flex items-center gap-2 text-accent hover:underline">
                <FileSignature className="h-3.5 w-3.5" /> Daftar sertifikat
              </Link>
              <Link href="/settings" className="flex items-center gap-2 text-accent hover:underline">
                <Lock className="h-3.5 w-3.5" /> Pengaturan akun
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}