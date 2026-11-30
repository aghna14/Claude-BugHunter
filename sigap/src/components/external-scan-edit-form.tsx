import { Save } from "lucide-react";
import { Modal } from "@/components/modal";
import { EXTERNAL_SCAN_TOOL_META } from "@/lib/constants";
import { updateExternalScan } from "@/app/actions/external-scans";

export type ExternalScanEditData = {
  id: string;
  title: string;
  tool: string;
  scanDate: string | null;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
  riskScore: number | null;
  notes: string | null;
  importedCount?: number;
};

const severityFields = [
  { name: "criticalCount", label: "Kritis", className: "border-rose-500/30 focus:border-rose-500" },
  { name: "highCount", label: "Tinggi", className: "border-orange-500/30 focus:border-orange-500" },
  { name: "mediumCount", label: "Sedang", className: "border-yellow-500/30 focus:border-yellow-500" },
  { name: "lowCount", label: "Rendah", className: "border-sky-500/30 focus:border-sky-500" },
  { name: "infoCount", label: "Info", className: "border-slate-500/30 focus:border-slate-500" },
] as const;

export function ExternalScanEditForm({
  scan,
  back = "/external-scans",
  trigger,
}: {
  scan: ExternalScanEditData;
  back?: string;
  trigger: React.ReactNode;
}) {
  return (
    <Modal
      title={`Ubah data ${scan.title}`}
      description="Perbarui metadata hasil pemindaian pihak ketiga. Berkas yang diunggah tidak berubah."
      width="max-w-2xl"
      trigger={trigger}
    >
      <form action={updateExternalScan} className="space-y-4">
        <input type="hidden" name="id" value={scan.id} />
        <input type="hidden" name="back" value={back} />

        <div>
          <label className="label" htmlFor={`title-${scan.id}`}>
            Judul laporan
          </label>
          <input id={`title-${scan.id}`} name="title" className="input" maxLength={180} defaultValue={scan.title} required />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`tool-${scan.id}`}>
              Alat pemindai
            </label>
            <select id={`tool-${scan.id}`} name="tool" className="input" defaultValue={scan.tool} required>
              {Object.entries(EXTERNAL_SCAN_TOOL_META).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`scanDate-${scan.id}`}>
              Tanggal pemindaian
            </label>
            <input
              id={`scanDate-${scan.id}`}
              name="scanDate"
              type="date"
              className="input"
              defaultValue={scan.scanDate ?? ""}
            />
          </div>
        </div>

        <fieldset className="rounded-lg border border-line p-3">
          <legend className="px-1 text-[11px] font-medium text-muted">Ringkasan temuan</legend>
          {scan.importedCount && scan.importedCount > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {severityFields.map((f) => (
                  <div key={f.name}>
                    <label className="label">{f.label}</label>
                    <input
                      disabled
                      readOnly
                      value={scan[f.name]}
                      className="input cursor-not-allowed opacity-60"
                      title="Mengikuti temuan yang sudah diimpor"
                    />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                {scan.importedCount} temuan sudah masuk ke daftar kerentanan. Ringkasan ini mengikuti data temuan tersebut —
                ubah severity lewat halaman detail temuan (disposisi), bukan di sini.
              </p>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {severityFields.map((f) => (
                <div key={f.name}>
                  <label className="label" htmlFor={`${f.name}-${scan.id}`}>
                    {f.label}
                  </label>
                  <input
                    id={`${f.name}-${scan.id}`}
                    name={f.name}
                    type="number"
                    min={0}
                    step={1}
                    defaultValue={scan[f.name]}
                    className={`input ${f.className}`}
                  />
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 sm:w-1/2 sm:pr-2">
            <label className="label" htmlFor={`riskScore-${scan.id}`}>
              Skor risiko <span className="text-muted">(0–100)</span>
            </label>
            <input
              id={`riskScore-${scan.id}`}
              name="riskScore"
              type="number"
              min={0}
              max={100}
              step="0.1"
              className="input"
              defaultValue={scan.riskScore ?? ""}
            />
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor={`notes-${scan.id}`}>
            Catatan
          </label>
          <textarea
            id={`notes-${scan.id}`}
            name="notes"
            rows={3}
            maxLength={4000}
            className="input resize-y"
            defaultValue={scan.notes ?? ""}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
          <button type="submit" className="btn-primary btn-sm">
            <Save className="h-3.5 w-3.5" /> Simpan perubahan
          </button>
        </div>
      </form>
    </Modal>
  );
}