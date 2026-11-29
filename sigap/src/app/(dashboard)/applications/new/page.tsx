import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Globe,
  Info,
  Layers,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { createApplication } from "@/app/actions/applications";

export default async function NewApplicationPage() {
  const user = await requireUser();
  const [opds, opd] = await Promise.all([
    user.role === "OPD"
      ? Promise.resolve([])
      : prisma.opd.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
    user.opdId ? prisma.opd.findUnique({ where: { id: user.opdId } }) : Promise.resolve(null),
  ]);

  const steps = [
    { title: "Isi formulir", desc: "Lengkapi data teknis dan penanggung jawab aplikasi.", active: true },
    { title: "Review Diskominfo", desc: "Verifikasi kelengkapan dokumen pengajuan." },
    { title: "Asesmen keamanan", desc: "Pengujian kerentanan oleh tim auditor." },
    { title: "Sertifikat & watermark", desc: "Badge resmi untuk dipasang di website OPD." },
  ];

  return (
    <div>
      <PageHeader
        title="Ajukan Aplikasi"
        description="Daftarkan aplikasi perangkat daerah untuk dilakukan asesmen keamanan dan sertifikasi."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Aplikasi OPD", href: "/applications" }, { label: "Pengajuan Baru" }]}
        actions={
          <Link href="/applications" className="btn-ghost">
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Link>
        }
      />

      <form action={createApplication} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          <section className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10">
                <Layers className="h-4 w-4 text-indigo-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Informasi Aplikasi</h2>
                <p className="text-xs text-muted">Data utama aplikasi yang akan dinilai keamanannya.</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {user.role !== "OPD" ? (
                <div className="sm:col-span-2">
                  <label className="label">Perangkat Daerah *</label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <select name="opdId" required className="input pl-9" defaultValue={user.opdId ?? ""}>
                      <option value="" disabled>Pilih perangkat daerah…</option>
                      {opds.map((o) => (
                        <option key={o.id} value={o.id}>{o.name} ({o.code})</option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="sm:col-span-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted">Perangkat Daerah</p>
                  <p className="mt-0.5 text-sm font-semibold">{opd?.name ?? user.opd?.name}</p>
                  <p className="text-[11px] text-muted">Pengajuan atas nama instansi Anda.</p>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="label">Nama Aplikasi *</label>
                <input name="name" required className="input" placeholder="Contoh: SIMPEG Ciamis" />
              </div>

              <div>
                <label className="label">Jenis Aplikasi *</label>
                <select name="type" className="input" defaultValue="WEBSITE">
                  <option value="WEBSITE">Website / Portal</option>
                  <option value="APLIKASI_API">Aplikasi / API</option>
                  <option value="MOBILE">Aplikasi Mobile</option>
                </select>
              </div>

              <div>
                <label className="label">Lingkungan *</label>
                <select name="environment" className="input" defaultValue="PRODUCTION">
                  <option value="PRODUCTION">Produksi</option>
                  <option value="STAGING">Staging</option>
                  <option value="DEVELOPMENT">Development</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="label">URL Aplikasi</label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input name="url" className="input pl-9" placeholder="https://aplikasi.ciamiskab.go.id" />
                </div>
                <p className="mt-1 text-[10px] text-muted">Alamat yang akan diuji oleh tim asesor. Wajib untuk aplikasi produksi.</p>
              </div>

              <div>
                <label className="label">Teknologi / Stack</label>
                <input name="techStack" className="input" placeholder="Laravel 10, MySQL, Bootstrap" />
              </div>

              <div>
                <label className="label">Klasifikasi Data</label>
                <select name="dataClass" className="input" defaultValue="PUBLIK">
                  <option value="PUBLIK">Publik</option>
                  <option value="TERBATAS">Terbatas</option>
                  <option value="RAHASIA">Rahasia</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="label">Deskripsi Aplikasi</label>
                <textarea name="description" rows={3} className="input resize-none" placeholder="Jelaskan fungsi dan pengguna aplikasi…" />
              </div>

              <div className="sm:col-span-2">
                <label className="label">Repositori Kode (opsional)</label>
                <input name="repoUrl" className="input" placeholder="https://github.com/opd/repo" />
                <p className="mt-1 text-[10px] text-muted">Kosongkan jika source code tidak dapat dibagikan. Jangan sertakan kredensial pada kolom ini.</p>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500/10">
                <UserRound className="h-4 w-4 text-emerald-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Penanggung Jawab Teknis</h2>
                <p className="text-xs text-muted">Narahubung selama proses asesmen dan perbaikan.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Nama PIC</label>
                <input name="picName" className="input" placeholder="Nama lengkap" defaultValue={user.name} />
              </div>
              <div>
                <label className="label">Nomor WhatsApp / Telepon</label>
                <input name="picPhone" className="input" placeholder="08xx-xxxx-xxxx" defaultValue={user.phone ?? ""} />
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-500/10">
                <FileText className="h-4 w-4 text-amber-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Catatan Pengajuan</h2>
                <p className="text-xs text-muted">Informasi tambahan untuk tim asesmen.</p>
              </div>
            </div>
            <textarea name="submissionNote" rows={3} className="input resize-none" placeholder="Contoh: Aplikasi akan diluncurkan bulan depan, mohon asesmen sebelum go-live." />
          </section>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="submit" name="intent" value="draft" className="btn-outline">
              Simpan sebagai Draf
            </button>
            <button type="submit" name="intent" value="submit" className="btn-primary">
              <Send className="h-4 w-4" /> Kirim Pengajuan
            </button>
          </div>
        </div>

        <aside className="space-y-4 xl:col-span-4">
          <div className="card sticky top-24 p-5">
            <h2 className="text-sm font-semibold">Alur Pengajuan</h2>
            <p className="mt-0.5 text-xs text-muted">Empat tahap hingga aplikasi tersertifikasi.</p>
            <div className="mt-4 space-y-0">
              {steps.map((s, i) => (
                <div key={s.title} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < steps.length - 1 && <span className="absolute left-[13px] top-7 h-full w-px bg-line" />}
                  <span className={`z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${s.active ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-surface-2 text-muted"}`}>
                    {s.active ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <div className="pt-0.5">
                    <p className={`text-xs font-semibold ${s.active ? "text-fg" : "text-fg/80"}`}>{s.title}</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-3.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-500 dark:text-indigo-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Standar asesmen
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                OWASP Top 10, OWASP ASVS 4.0, dan PTES. Seluruh temuan akan dilaporkan beserta rekomendasi perbaikan.
              </p>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2/40 p-3">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <p className="text-[10px] leading-relaxed text-muted">
                Aplikasi yang lulus asesmen akan memperoleh sertifikat keamanan dan watermark resmi untuk dipasang di website OPD.
              </p>
            </div>

            <a href="mailto:diskominfo@ciamiskab.go.id" className="mt-3 flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-[11px] font-medium text-muted hover:border-accent/30 hover:text-fg">
              Butuh bantuan? Hubungi Diskominfo <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </aside>
      </form>
    </div>
  );
}