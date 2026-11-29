import { Radar } from "lucide-react";
import { Modal } from "@/components/modal";
import { SCAN_PROFILE_META } from "@/lib/constants";
import { createScanJob } from "@/app/actions/scans";

export type ScanAppOption = { id: string; name: string; opdName: string; url: string | null };

export function ScanForm({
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