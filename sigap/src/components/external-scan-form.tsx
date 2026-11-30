"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, FileUp, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { Modal } from "@/components/modal";
import { EXTERNAL_SCAN_ACCEPT, EXTERNAL_SCAN_TOOL_META, SEVERITIES, SEVERITY_META } from "@/lib/constants";
import { uploadExternalScan } from "@/app/actions/external-scans";
import {
  countSeverities,
  parseExternalReport,
  type FindingDraft,
  type FindingSeverity,
} from "@/lib/external-scan-parse";

export type ExternalScanAppOption = { id: string; name: string; opdName: string };

const severityFields = [
  { name: "criticalCount", label: "Kritis", className: "border-rose-500/30 focus:border-rose-500" },
  { name: "highCount", label: "Tinggi", className: "border-orange-500/30 focus:border-orange-500" },
  { name: "mediumCount", label: "Sedang", className: "border-yellow-500/30 focus:border-yellow-500" },
  { name: "lowCount", label: "Rendah", className: "border-sky-500/30 focus:border-sky-500" },
  { name: "infoCount", label: "Info", className: "border-slate-500/30 focus:border-slate-500" },
] as const;

const PLACEHOLDER_CATEGORY = "A05:2021 Security Misconfiguration";

type ParseInfo = {
  ok: boolean;
  format: string;
  count: number;
  message?: string;
};

function newFinding(): FindingDraft {
  return { title: "", severity: "MEDIUM", category: PLACEHOLDER_CATEGORY };
}

function textFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function ExternalScanForm({
  apps = [],
  fixedApp,
  back = "/external-scans",
  trigger,
  title = "Unggah hasil pemindaian pihak ketiga",
  description = "Lampirkan laporan dari Acunetix, Nessus, Burp, ZAP, dan sejenisnya. Temuan diimpor ke daftar kerentanan dan dapat ditriase seperti temuan pemindaian internal.",
  width = "max-w-3xl",
}: {
  apps?: ExternalScanAppOption[];
  fixedApp?: ExternalScanAppOption;
  back?: string;
  trigger: React.ReactNode;
  title?: string;
  description?: string;
  width?: string;
}) {
  const [tool, setTool] = useState("ACUNETIX");
  const [findings, setFindings] = useState<FindingDraft[]>([]);
  const [parsing, setParsing] = useState(false);
  const [parseInfo, setParseInfo] = useState<ParseInfo | null>(null);

  const counts = useMemo(() => countSeverities(findings), [findings]);
  const hasFindings = findings.length > 0;

  // Drop blank rows so an accidentally added empty card does not fail validation.
  const serializedFindings = useMemo(
    () => JSON.stringify(findings.filter((f) => f.title.trim().length > 0)),
    [findings],
  );

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFindings([]);
    setParseInfo(null);
    if (!file) return;

    const ext = textFileExtension(file.name);
    const textExtensions = ["xml", "nessus", "json", "csv", "txt", "html", "htm"];
    if (!textExtensions.includes(ext)) {
      setParseInfo({
        ok: false,
        format: ext ? ext.toUpperCase() : "Berkas",
        count: 0,
        message:
          "Berkas ini tidak dapat diurai otomatis. Berkas tetap tersimpan sebagai lampiran — tambahkan temuan secara manual agar ikut masuk ke daftar kerentanan.",
      });
      return;
    }

    setParsing(true);
    try {
      const text = await file.text();
      const result = parseExternalReport({ fileName: file.name, text });
      setParseInfo({
        ok: result.ok,
        format: result.format,
        count: result.findings.length,
        message: result.message,
      });
      if (result.findings.length > 0) {
        setFindings(result.findings);
        if (result.tool && EXTERNAL_SCAN_TOOL_META[result.tool]) setTool(result.tool);
      }
    } catch {
      setParseInfo({
        ok: false,
        format: ext.toUpperCase(),
        count: 0,
        message: "Gagal membaca berkas. Tambahkan temuan secara manual.",
      });
    } finally {
      setParsing(false);
    }
  }

  function updateFinding(index: number, patch: Partial<FindingDraft>) {
    setFindings((prev) => prev.map((finding, i) => (i === index ? { ...finding, ...patch } : finding)));
  }

  function removeFinding(index: number) {
    setFindings((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <Modal title={title} description={description} width={width} trigger={trigger}>
      <form action={uploadExternalScan} className="space-y-4">
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="findings" value={serializedFindings} />

        {fixedApp ? (
          <>
            <input type="hidden" name="applicationId" value={fixedApp.id} />
            <div className="rounded-lg border border-line bg-surface-2/60 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-muted">Aplikasi / OPD</p>
              <p className="mt-0.5 text-[13px] font-medium text-fg">{fixedApp.name}</p>
              <p className="text-[11px] text-muted">{fixedApp.opdName}</p>
            </div>
          </>
        ) : (
          <div>
            <label className="label" htmlFor="applicationId">
              Aplikasi / OPD
            </label>
            <select id="applicationId" name="applicationId" className="input" required defaultValue="">
              <option value="" disabled>
                Pilih aplikasi tujuan...
              </option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.opdName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="tool">
              Alat pemindai
            </label>
            <select
              id="tool"
              name="tool"
              className="input"
              required
              value={tool}
              onChange={(e) => setTool(e.target.value)}
            >
              {Object.entries(EXTERNAL_SCAN_TOOL_META).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="scanDate">
              Tanggal pemindaian
            </label>
            <input id="scanDate" name="scanDate" type="date" className="input" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="title">
            Judul laporan <span className="text-muted">(opsional)</span>
          </label>
          <input
            id="title"
            name="title"
            className="input"
            maxLength={180}
            placeholder="Contoh: Acunetix scan e-PPID — Januari 2026"
          />
        </div>

        <div>
          <label className="label" htmlFor="file">
            Berkas laporan
          </label>
          <label
            htmlFor="file"
            className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line bg-surface-2/40 px-4 py-5 text-center transition-colors hover:border-accent/40 hover:bg-surface-2"
          >
            <FileUp className="h-5 w-5 text-muted" />
            <span className="text-[12px] font-medium text-fg">Pilih berkas hasil pemindaian</span>
            <span className="text-[10.5px] text-muted">PDF, HTML, XML/Nessus, JSON, CSV, TXT, atau ZIP · maks. 15 MB</span>
          </label>
          <input
            id="file"
            name="file"
            type="file"
            accept={EXTERNAL_SCAN_ACCEPT}
            required
            onChange={handleFileChange}
            className="mt-2 block w-full text-[11px] file:mr-3 file:rounded-md file:border-0 file:bg-accent/10 file:px-3 file:py-1.5 file:text-[11px] file:font-medium file:text-accent"
          />
          <p className="mt-1.5 text-[10.5px] text-muted">
            XML/JSON/CSV dari Acunetix, Nessus, Burp, ZAP, dan Nikto diurai otomatis. Berkas PDF/HTML/ZIP tetap
            terlampir dan temuan dapat diisi manual.
          </p>
        </div>

        {parsing && (
          <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Membaca dan mengurai berkas...
          </div>
        )}

        {!parsing && parseInfo && (
          <div
            className={
              parseInfo.ok
                ? "flex items-start gap-2 rounded-lg border border-teal-500/25 bg-teal-500/[0.06] px-3 py-2.5 text-[11px]"
                : "flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-[11px]"
            }
          >
            {parseInfo.ok ? (
              <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            )}
            <div>
              <p className="font-medium">
                {parseInfo.ok
                  ? `${parseInfo.count} temuan terdeteksi · ${parseInfo.format}`
                  : `Tidak ada temuan terbaca · ${parseInfo.format}`}
              </p>
              {parseInfo.message && <p className="mt-0.5 text-muted">{parseInfo.message}</p>}
            </div>
          </div>
        )}

        <section className="rounded-lg border border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-fg">Temuan yang akan diimpor</p>
              <p className="text-[10.5px] text-muted">
                Temuan masuk ke tabel kerentanan aplikasi dan bisa ditriase, diperbaiki, lalu diverifikasi.
              </p>
            </div>
            <button type="button" className="btn-outline btn-sm" onClick={() => setFindings((prev) => [...prev, newFinding()])}>
              <Plus className="h-3.5 w-3.5" /> Tambah temuan
            </button>
          </div>

          <div className="space-y-2 p-3">
            {hasFindings ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {SEVERITIES.map((s) => (
                    <span key={s} className={`badge text-[10px] ${SEVERITY_META[s].className}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${SEVERITY_META[s].dot}`} />
                      {counts[s]} {SEVERITY_META[s].short}
                    </span>
                  ))}
                </div>
                <input type="hidden" name="criticalCount" value={counts.CRITICAL} />
                <input type="hidden" name="highCount" value={counts.HIGH} />
                <input type="hidden" name="mediumCount" value={counts.MEDIUM} />
                <input type="hidden" name="lowCount" value={counts.LOW} />
                <input type="hidden" name="infoCount" value={counts.INFO} />

                <div className="max-h-[46vh] space-y-2 overflow-y-auto pr-1">
                  {findings.map((finding, index) => (
                    <div key={index} className="space-y-2 rounded-lg border border-line bg-surface-2/30 p-2.5">
                      <div className="flex items-start gap-2">
                        <span className="mt-2 w-5 shrink-0 text-right font-mono text-[10px] text-muted">{index + 1}.</span>
                        <input
                          className="input flex-1"
                          value={finding.title}
                          maxLength={300}
                          placeholder="Judul temuan"
                          onChange={(e) => updateFinding(index, { title: e.target.value })}
                        />
                        <select
                          className="input w-28"
                          value={finding.severity}
                          onChange={(e) => updateFinding(index, { severity: e.target.value as FindingSeverity })}
                        >
                          {SEVERITIES.map((s) => (
                            <option key={s} value={s}>
                              {SEVERITY_META[s].label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn-ghost btn-sm text-rose-500 hover:text-rose-600"
                          title="Hapus baris"
                          onClick={() => removeFinding(index)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          className="input"
                          value={finding.surface ?? ""}
                          maxLength={500}
                          placeholder="Endpoint / surface"
                          onChange={(e) => updateFinding(index, { surface: e.target.value })}
                        />
                        <input
                          className="input"
                          type="number"
                          min={0}
                          max={10}
                          step="0.1"
                          value={finding.cvss ?? ""}
                          placeholder="CVSS (0–10)"
                          onChange={(e) => {
                            const raw = e.target.value;
                            const value = raw === "" ? undefined : Number(raw);
                            updateFinding(index, { cvss: Number.isFinite(value) ? value : undefined });
                          }}
                        />
                        <input
                          className="input"
                          value={finding.cwe ?? ""}
                          maxLength={80}
                          placeholder="CWE (mis. CWE-79)"
                          onChange={(e) => updateFinding(index, { cwe: e.target.value })}
                        />
                      </div>
                      <details className="text-[11px]">
                        <summary className="cursor-pointer select-none text-muted">Detail (deskripsi, bukti, rekomendasi)</summary>
                        <div className="mt-2 space-y-2">
                          <textarea
                            className="input resize-y"
                            rows={2}
                            maxLength={8000}
                            value={finding.description ?? ""}
                            placeholder="Deskripsi teknis"
                            onChange={(e) => updateFinding(index, { description: e.target.value })}
                          />
                          <textarea
                            className="input resize-y"
                            rows={2}
                            maxLength={8000}
                            value={finding.evidence ?? ""}
                            placeholder="Bukti / evidence (opsional)"
                            onChange={(e) => updateFinding(index, { evidence: e.target.value })}
                          />
                          <textarea
                            className="input resize-y"
                            rows={2}
                            maxLength={8000}
                            value={finding.remediation ?? ""}
                            placeholder="Rekomendasi perbaikan"
                            onChange={(e) => updateFinding(index, { remediation: e.target.value })}
                          />
                          <input
                            className="input"
                            maxLength={2000}
                            value={finding.reference ?? ""}
                            placeholder="Referensi (opsional)"
                            onChange={(e) => updateFinding(index, { reference: e.target.value })}
                          />
                        </div>
                      </details>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <fieldset className="rounded-lg border border-line p-3">
                <legend className="px-1 text-[11px] font-medium text-muted">Ringkasan temuan manual</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {severityFields.map((f) => (
                    <div key={f.name}>
                      <label className="label" htmlFor={f.name}>
                        {f.label}
                      </label>
                      <input
                        id={f.name}
                        name={f.name}
                        type="number"
                        min={0}
                        step={1}
                        defaultValue={0}
                        className={`input ${f.className}`}
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  Untuk berkas yang tidak dapat diurai, isi jumlah temuan per severity. Setiap angka dibuat menjadi
                  temuan yang bisa ditriase dan diperbaiki seperti temuan pemindaian internal.
                </p>
              </fieldset>
            )}
          </div>
        </section>

        <div>
          <label className="label" htmlFor="notes">
            Catatan <span className="text-muted">(opsional)</span>
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={4000}
            className="input resize-y"
            placeholder="Konteks tambahan, cakupan pemindaian, atau tindak lanjut yang disarankan."
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
          <button type="submit" className="btn-primary btn-sm">
            <Upload className="h-3.5 w-3.5" /> Simpan & impor temuan
          </button>
        </div>
      </form>
    </Modal>
  );
}