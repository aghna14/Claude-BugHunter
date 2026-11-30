import { Radar, ShieldCheck, KeyRound } from "lucide-react";
import { Modal } from "@/components/modal";
import { SCAN_PROFILE_META } from "@/lib/constants";
import { createScanJob } from "@/app/actions/scans";
import { loadScannerConfig } from "@/lib/scanner/config";

export type ScanAppOption = { id: string; name: string; opdName: string; url: string | null };

export async function ScanForm({
  apps = [],
  fixedApp,
  back = "/scans",
  trigger,
  title = "Jalankan pemindaian keamanan",
  description = "Pilih aplikasi dan profil pemindaian. Temuan akan tercatat otomatis ke tabel kerentanan.",
  width = "max-w-xl",
}: {
  apps?: ScanAppOption[];
  fixedApp?: ScanAppOption;
  back?: string;
  trigger: React.ReactNode;
  title?: string;
  description?: string;
  width?: string;
}) {
  const scannerConfig = await loadScannerConfig();
  return (
    <Modal title={title} description={description} width={width} trigger={trigger}>
      <form action={createScanJob} className="space-y-4">
        <input type="hidden" name="back" value={back} />

        {fixedApp ? (
          <>
            <input type="hidden" name="applicationId" value={fixedApp.id} />
            <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-muted">Aplikasi</p>
              <p className="text-sm font-semibold text-fg">{fixedApp.name}</p>
              <p className="text-[10px] text-muted">{fixedApp.opdName}</p>
            </div>
          </>
        ) : (
          <div>
            <label className="label">Aplikasi *</label>
            <select name="applicationId" required defaultValue="" className="input">
              <option value="" disabled>
                Pilih aplikasi...
              </option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.opdName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="label">Profil pemindaian</label>
          <select name="profile" defaultValue="STANDARD" className="input">
            {Object.entries(SCAN_PROFILE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label} — {meta.description}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[10px] text-muted">
            Profil <strong>Mendalam</strong> menjalankan adapter Claude-BugHunter (recon permukaan serangan) bila tersedia.
          </p>
        </div>

        <div>
          <label className="label">URL target</label>
          <input
            name="target"
            className="input font-mono text-xs"
            defaultValue={fixedApp?.url ?? ""}
            placeholder={fixedApp?.url ?? "https://aplikasi.ciamiskab.go.id"}
          />
          <p className="mt-1 text-[10px] text-muted">
            Kosongkan untuk memakai URL aplikasi. Hanya http/https. Target alamat internal diblokir kecuali diizinkan admin.
          </p>
        </div>

        {scannerConfig.enableAuthReplay && (
          <details className="rounded-xl border border-line bg-surface-2/40 p-3">
            <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-fg">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Uji terautentikasi IDOR/BOLA (opsional, profil Mendalam)
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-[10px] leading-relaxed text-muted">
                Modul ini hanya mengirim <strong>GET read-only</strong> dengan dua sesi berbeda. Sesi disimpan terenkripsi, tidak
                ditampilkan pada log, dan dihapus otomatis setelah pemindaian selesai. Temuan dibuat hanya jika akun B benar-benar melihat
                nilai marker milik akun A.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Cookie akun A</label>
                  <input
                    name="identityA"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    className="input font-mono text-[11px]"
                    placeholder="PHPSESSID=...; token=..."
                  />
                </div>
                <div>
                  <label className="label">Cookie akun B</label>
                  <input
                    name="identityB"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    className="input font-mono text-[11px]"
                    placeholder="PHPSESSID=...; token=..."
                  />
                </div>
              </div>
              <div>
                <label className="label">Marker akun A</label>
                <input
                  name="markerA"
                  className="input font-mono text-[11px]"
                  placeholder="Nilai unik yang hanya terlihat oleh akun A"
                />
                <p className="mt-1 text-[10px] text-muted">
                  Contoh: email internal atau judul dokumen milik akun A. Minimal 6 karakter.
                </p>
              </div>
              <div>
                <label className="label">Endpoint uji (satu per baris, wajib memuat {"{id}"})</label>
                <textarea
                  name="idorEndpoints"
                  rows={3}
                  spellCheck={false}
                  className="input font-mono text-[11px]"
                  placeholder={"https://aplikasi.ciamiskab.go.id/api/dokumen/{id}"}
                />
              </div>
              <div>
                <label className="label">ID objek milik akun A (satu per baris)</label>
                <textarea
                  name="objectIds"
                  rows={3}
                  spellCheck={false}
                  className="input font-mono text-[11px]"
                  placeholder={"123\n124"}
                />
              </div>
            </div>
          </details>
        )}

        {scannerConfig.enableAuthScan && (
          <details className="rounded-xl border border-line bg-surface-2/40 p-3">
            <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-fg">
              <KeyRound className="h-3.5 w-3.5 text-sky-500" />
              Scan ber-autentikasi / login form (opsional, profil Mendalam)
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-[10px] leading-relaxed text-muted">
                Scanner akan login sendiri memakai formulir di bawah, lalu merayapi dan menguji area yang sudah login. Kredensial
                dienkripsi (AES-256-GCM) dan <strong>dihapus dari basis data</strong> setelah pemindaian selesai. Jangan gunakan akun
                produksi tanpa izin.
              </p>
              <div>
                <label className="label">URL halaman login</label>
                <input
                  name="loginUrl"
                  className="input font-mono text-xs"
                  placeholder={fixedApp?.url ?? "https://aplikasi.ciamiskab.go.id/login"}
                />
                <p className="mt-1 text-[10px] text-muted">Kosongkan untuk memakai URL target.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Username</label>
                  <input name="loginUsername" autoComplete="off" spellCheck={false} className="input" />
                </div>
                <div>
                  <label className="label">Password</label>
                  <input name="loginPassword" type="password" autoComplete="off" className="input" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Nama field username (opsional)</label>
                  <input name="loginUserField" className="input font-mono text-[11px]" placeholder="otomatis" />
                </div>
                <div>
                  <label className="label">Nama field password (opsional)</label>
                  <input name="loginPassField" className="input font-mono text-[11px]" placeholder="otomatis" />
                </div>
              </div>
              <div>
                <label className="label">Penanda sukses login (opsional)</label>
                <input name="loginSuccess" className="input font-mono text-[11px]" placeholder="mis. Dashboard atau Logout" />
              </div>
            </div>
          </details>
        )}

        <label className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[11px] leading-relaxed text-muted">
          <input type="checkbox" name="consent" required className="mt-0.5" />
          <span>
            Saya menyatakan memiliki <strong className="text-fg">izin/otorisasi</strong> untuk menguji target ini. Pemindaian
            bersifat aktif dan temuannya dicatat otomatis atas nama saya.
          </span>
        </label>

        <div className="flex justify-end border-t border-line pt-4">
          <button type="submit" className="btn-primary">
            <Radar className="h-4 w-4" /> Mulai Pemindaian
          </button>
        </div>
      </form>
    </Modal>
  );
}