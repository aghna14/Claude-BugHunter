import Link from "next/link";
import {
  AlertTriangle,
  Braces,
  CalendarClock,
  CheckCircle2,
  Gauge,
  KeyRound,
  Link2,
  Lock,
  Radar,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  Fingerprint,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureScannerConfig } from "@/lib/scanner/config";
import { cbhAvailability } from "@/lib/scanner/cbh";
import { probeNuclei, bundledTemplatesDir } from "@/lib/scanner/nuclei";
import { PageHeader } from "@/components/page-header";
import { resetScannerConfig, updateScannerConfig } from "@/app/actions/scanner-settings";
import { deleteFindingRule } from "@/app/actions/vulnerabilities";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function Toggle({
  name,
  label,
  description,
  defaultChecked,
  icon: Icon,
}: {
  name: string;
  label: string;
  description: string;
  defaultChecked: boolean;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/40">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <Icon className="h-3.5 w-3.5 text-accent" /> {label}
        </span>
        <span className="mt-1 block text-[10.5px] leading-relaxed text-muted">{description}</span>
      </span>
    </label>
  );
}

function EnvRow({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={`flex items-center gap-1 text-right text-[11px] font-medium ${ok ? "text-emerald-500" : "text-rose-500"}`}>
        {ok ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
        {detail}
      </span>
    </div>
  );
}

export default async function ScannerSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const ok = single(sp.ok);
  const err = single(sp.err);

  const config = await ensureScannerConfig();
  const cbh = cbhAvailability();
  const nuclei = await probeNuclei(config.nucleiBin);
  const nucleiTemplates = bundledTemplatesDir();
  const findingRules = await prisma.findingRule.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { application: { select: { name: true } } },
  });
  const privateAllowed = process.env.SCANNER_ALLOW_PRIVATE === "true";
  const secretOk = (process.env.SESSION_SECRET ?? "").trim().length >= 16;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Konfigurasi Pemindai"
        description="Kendalikan modul pemindaian mendalam, batas probing, dan perilaku modul konfirmasi. Hanya Super Admin."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Pengaturan", href: "/settings" },
          { label: "Pemindai" },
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
          <form action={updateScannerConfig} className="space-y-4">
            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10">
                  <Radar className="h-4 w-4 text-indigo-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Modul pemindaian mendalam</h2>
                  <p className="text-xs text-muted">Berlaku untuk pemindaian baru dengan profil Mendalam (DEEP).</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle
                  name="enableSecrets"
                  label="Paparan kredensial"
                  description="Pindai HTML + bundle JS dengan katalog 48 pola. Nilai selalu diredaksi. Menghasilkan temuan HIGH/MEDIUM dengan bukti."
                  defaultChecked={config.enableSecrets}
                  icon={KeyRound}
                />
                <Toggle
                  name="enablePlatform"
                  label="Platform / .well-known"
                  description="Firebase config, OAuth/OIDC discovery, security.txt, robots.txt. Temuan hanya untuk disclosure yang konkret."
                  defaultChecked={config.enablePlatform}
                  icon={Server}
                />
                <Toggle
                  name="enableOpenapi"
                  label="OpenAPI auth-sweep"
                  description="Baca spesifikasi OpenAPI, lalu uji operasi GET yang dideklarasikan aman tanpa kredensial. Menghasilkan BFLA terkonfirmasi."
                  defaultChecked={config.enableOpenapi}
                  icon={Braces}
                />
                <Toggle
                  name="enableRedirect"
                  label="Konfirmasi open redirect"
                  description="Uji parameter redirect yang ditemukan dengan host canary. Hanya membaca header Location, canary tidak pernah dihubungi."
                  defaultChecked={config.enableRedirect}
                  icon={Link2}
                />
                <Toggle
                  name="enableLoginHardening"
                  label="Petunjuk login (CAPTCHA/CSRF)"
                  description="GET halaman login lalu laporkan petunjuk CAPTCHA, token anti-CSRF, action HTTP, dan method GET. Read-only: tidak pernah mencoba login. Semua hasil INFO untuk ditinjau manual."
                  defaultChecked={config.enableLoginHardening}
                  icon={ShieldCheck}
                />
                <Toggle
                  name="enableAuthReplay"
                  label="Uji terautentikasi IDOR/BOLA"
                  description="Aktifkan input dua sesi pada form pemindaian. Hanya GET read-only; temuan dibuat hanya bila marker akun A terlihat oleh akun B."
                  defaultChecked={config.enableAuthReplay}
                  icon={Users}
                />
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[10.5px] leading-relaxed text-muted">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Lock className="h-3.5 w-3.5" /> Catatan keamanan
                  </span>
                  <p className="mt-1">
                    Uji terautentikasi mengirim Cookie dua akun. Sesi disimpan terenkripsi (AES-256-GCM), tidak ditulis ke log,
                    dan blob sesi dihapus dari basis data setelah pemindaian berhasil. Aktifkan hanya bila Anda memiliki otorisasi tertulis
                    untuk kedua akun uji.
                  </p>
                </div>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-rose-500/10">
                  <Zap className="h-4 w-4 text-rose-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Nuclei · templat CVE / misconfiguration</h2>
                  <p className="text-xs text-muted">Opsional. Hanya berjalan pada profil Mendalam bila binary tersedia.</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle
                  name="enableNuclei"
                  label="Aktifkan modul Nuclei"
                  description="Menjalankan templat Nuclei read-only (CVE, exposure, misconfiguration). Tag intrusive/fuzz/file/headless selalu dikecualikan dan interactsh dimatikan."
                  defaultChecked={config.enableNuclei}
                  icon={Zap}
                />
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[10.5px] leading-relaxed text-muted">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Lock className="h-3.5 w-3.5" /> Prasyarat
                  </span>
                  <p className="mt-1">
                    Binary <code>nuclei</code> dan direktori templat harus terpasang di server. Bila tidak tersedia, modul dilewati
                    tanpa menggagalkan pemindaian.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Binary / path Nuclei</label>
                  <input
                    name="nucleiBin"
                    defaultValue={config.nucleiBin}
                    className="input font-mono text-xs"
                    placeholder="nuclei"
                  />
                  <p className="mt-1 text-[10px] text-muted">Nama di PATH atau path absolut.</p>
                </div>
                <div>
                  <label className="label">Severity templat</label>
                  <input
                    name="nucleiSeverities"
                    defaultValue={config.nucleiSeverities}
                    className="input font-mono text-xs"
                    placeholder="critical,high,medium"
                  />
                  <p className="mt-1 text-[10px] text-muted">Daftar dipisah koma.</p>
                </div>
                <div>
                  <label className="label">Tag templat (opsional)</label>
                  <input
                    name="nucleiTags"
                    defaultValue={config.nucleiTags}
                    className="input font-mono text-xs"
                    placeholder="cve,exposure,misconfig"
                  />
                  <p className="mt-1 text-[10px] text-muted">Kosongkan untuk semua templat pada severity di atas.</p>
                </div>
                <div>
                  <label className="label">Batas waktu (detik)</label>
                  <input
                    name="nucleiTimeoutSec"
                    type="number"
                    min={10}
                    max={600}
                    defaultValue={config.nucleiTimeoutSec}
                    className="input"
                  />
                  <p className="mt-1 text-[10px] text-muted">Proses dihentikan bila melewati batas ini.</p>
                </div>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-500/10">
                  <CalendarClock className="h-4 w-4 text-teal-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Pemindaian terjadwal</h2>
                  <p className="text-xs text-muted">Mengaktifkan tick penjadwal global. Jadwal per aplikasi diatur di tab Pemindaian.</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle
                  name="enableSchedule"
                  label="Aktifkan penjadwalan"
                  description="Penjadwal di dalam server memeriksa aplikasi yang jatuh tempo lalu menjalankan pemindaian baru (purpose=SCHEDULED)."
                  defaultChecked={config.enableSchedule}
                  icon={CalendarClock}
                />
                <div className="rounded-xl border border-line bg-surface-2/40 p-3 text-[10.5px] leading-relaxed text-muted">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <Gauge className="h-3.5 w-3.5 text-teal-500" /> Interval pemeriksaan
                  </span>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      name="scheduleTickMinutes"
                      type="number"
                      min={1}
                      max={1440}
                      defaultValue={config.scheduleTickMinutes}
                      className="input w-24"
                    />
                    <span className="text-[11px]">menit</span>
                  </div>
                  <p className="mt-2">
                    Perubahan interval tick berlaku setelah server dijalankan ulang. Dapat juga dipicu dari cron eksternal lewat{" "}
                    <code>POST /api/scanner/tick</code>.
                  </p>
                </div>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-cyan-500/10">
                  <Radar className="h-4 w-4 text-cyan-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Crawler &amp; uji aktif</h2>
                  <p className="text-xs text-muted">
                    Merayapi situs (same-origin) dan — bila diizinkan — mengirim payload uji injeksi. Read-only kecuali uji aktif.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle
                  name="enableCrawl"
                  label="Aktifkan crawler"
                  description="BFS same-origin: temukan halaman, tautan, formulir, dan parameter URL. Setiap request lewat guard SSRF."
                  defaultChecked={config.enableCrawl}
                  icon={Radar}
                />
                <Toggle
                  name="enableActiveTesting"
                  label="Aktifkan uji injeksi aktif"
                  description="SQLi/XSS/SSRF/LFI/command dengan payload. Tetap butuh izin per aplikasi. Hanya GET/POST terbatas."
                  defaultChecked={config.enableActiveTesting}
                  icon={Zap}
                />
                <Toggle
                  name="enableAuthScan"
                  label="Aktifkan scan ber-autentikasi"
                  description="Login dengan kredensial terenkripsi (atau cookie) lalu rayapi area login dan uji di dalam sesi."
                  defaultChecked={config.enableAuthScan}
                  icon={Lock}
                />
                <Toggle
                  name="enableHeadless"
                  label="Aktifkan headless browser"
                  description="Playwright Chromium untuk DOM-XSS/SPA. Butuh browser terpasang di server."
                  defaultChecked={config.enableHeadless}
                  icon={Braces}
                />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">Maks. halaman crawler</label>
                  <input name="crawlMaxPages" type="number" min={1} max={200} defaultValue={config.crawlMaxPages} className="input" />
                </div>
                <div>
                  <label className="label">Kedalaman crawl</label>
                  <input name="crawlMaxDepth" type="number" min={0} max={6} defaultValue={config.crawlMaxDepth} className="input" />
                </div>
                <div>
                  <label className="label">Maks. probe uji aktif</label>
                  <input name="activeMaxProbes" type="number" min={0} max={400} defaultValue={config.activeMaxProbes} className="input" />
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted">
                Uji aktif tidak akan berjalan pada aplikasi yang belum mencentang <strong>izinkan uji aktif</strong> di detail aplikasi.
              </p>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-500/10">
                  <Gauge className="h-4 w-4 text-violet-500" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Batas dan laju probing</h2>
                  <p className="text-xs text-muted">Menjaga pemindaian tetap sopan terhadap server target.</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">Maks. bundle JS</label>
                  <input
                    name="maxJsBundles"
                    type="number"
                    min={0}
                    max={40}
                    defaultValue={config.maxJsBundles}
                    className="input"
                  />
                  <p className="mt-1 text-[10px] text-muted">0 = hanya HTML.</p>
                </div>
                <div>
                  <label className="label">Maks. probe per modul</label>
                  <input
                    name="maxProbes"
                    type="number"
                    min={0}
                    max={200}
                    defaultValue={config.maxProbes}
                    className="input"
                  />
                  <p className="mt-1 text-[10px] text-muted">Batas atas permintaan per modul.</p>
                </div>
                <div>
                  <label className="label">Jeda antar-request (ms)</label>
                  <input
                    name="requestDelayMs"
                    type="number"
                    min={0}
                    max={2000}
                    defaultValue={config.requestDelayMs}
                    className="input"
                  />
                  <p className="mt-1 text-[10px] text-muted">Naikkan bila target sensitif.</p>
                </div>
              </div>

              <div className="mt-4">
                <label className="label">Host canary untuk uji open redirect</label>
                <input
                  name="canaryHost"
                  defaultValue={config.canaryHost}
                  className="input font-mono text-xs"
                  placeholder="linmas-canary.invalid"
                />
                <p className="mt-1 text-[10px] leading-relaxed text-muted">
                  Gunakan domain yang tidak pernah di-resolve (disarankan akhiran <code>.invalid</code>). Scanner hanya memeriksa
                  header <code>Location</code>; host ini tidak dihubungi.
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] text-muted">Perubahan berlaku untuk pekerjaan pemindaian berikutnya.</p>
                <button type="submit" className="btn-primary shrink-0">
                  <Save className="h-4 w-4" /> Simpan Konfigurasi
                </button>
              </div>
            </section>
          </form>

          <form action={resetScannerConfig}>
            <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">Kembalikan ke nilai bawaan</h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  Semua modul aman aktif, auth-replay nonaktif, canary <code>linmas-canary.invalid</code>.
                </p>
              </div>
              <button type="submit" className="btn-outline shrink-0">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            </section>
          </form>

          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-500/10">
                <Fingerprint className="h-4 w-4 text-amber-500" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">Aturan temuan (false-positive &amp; tuning)</h2>
                <p className="text-xs text-muted">
                  Diterapkan otomatis saat pemindaian berikutnya. Dikelola dari halaman detail tiap temuan.
                </p>
              </div>
            </div>
            {findingRules.length === 0 ? (
              <p className="text-[11px] text-muted">
                Belum ada aturan. Buka detail temuan lalu gunakan kartu <em>Disposisi &amp; Tuning</em> untuk menandai false
                positive, menerima risiko, atau meng-override severity.
              </p>
            ) : (
              <ul className="space-y-2">
                {findingRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-fg">
                        {rule.title ?? rule.fingerprint}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {rule.application.name} ·{" "}
                        <span className="font-semibold">{rule.action}</span>
                        {rule.severityOverride ? ` → ${rule.severityOverride}` : ""}
                        {rule.createdByName ? ` · ${rule.createdByName}` : ""}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[9px] text-muted/70">{rule.fingerprint}</p>
                    </div>
                    <form action={deleteFindingRule} className="shrink-0">
                      <input type="hidden" name="id" value={rule.id} />
                      <button type="submit" className="btn-ghost !px-2 !py-1 text-[10px] text-rose-500" title="Hapus aturan">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Status lingkungan
            </h2>
            <div className="space-y-2.5 text-[11px]">
              <EnvRow
                label="Adapter Claude-BugHunter"
                ok={cbh.ok}
                detail={cbh.ok ? "aktif" : "tidak tersedia"}
              />
              <EnvRow
                label="Python"
                ok={cbh.ok}
                detail={cbh.python}
              />
              <EnvRow
                label="Nuclei"
                ok={nuclei.ok}
                detail={nuclei.ok ? nuclei.detail : "tidak tersedia"}
              />
              <EnvRow
                label="Template Nuclei"
                ok={Boolean(nucleiTemplates)}
                detail={nucleiTemplates ? "repo-local (tools/nuclei/templates)" : "PATH/bawaan"}
              />
              <EnvRow
                label="SSRF guard"
                ok={!privateAllowed}
                detail={privateAllowed ? "dimatikan" : "aktif"}
              />
              <EnvRow
                label="SESSION_SECRET"
                ok={secretOk}
                detail={secretOk ? "kuat" : "tidak valid"}
              />
              <EnvRow
                label="Lingkungan"
                ok={true}
                detail={process.env.NODE_ENV === "production" ? "produksi" : "pengembangan"}
              />
            </div>
            {!cbh.ok && (
              <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[10px] leading-relaxed text-muted">
                {cbh.reason}
              </p>
            )}
            {privateAllowed && (
              <p className="mt-3 rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2 text-[10px] leading-relaxed text-rose-600 dark:text-rose-400">
                <code>SCANNER_ALLOW_PRIVATE=true</code> mematikan blokir alamat internal. Wajib <code>false</code> di produksi.
              </p>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-2 text-sm font-semibold">Apa yang dihasilkan tiap modul</h2>
            <ul className="space-y-2 text-[10.5px] leading-relaxed text-muted">
              <li>
                <strong className="text-fg">Kredensial:</strong> temuan HIGH/MEDIUM berisi pola, sumber, dan nilai teredaksi.
              </li>
              <li>
                <strong className="text-fg">OpenAPI:</strong> temuan HIGH hanya bila operasi &quot;secured&quot; merespons tanpa autentikasi.
              </li>
              <li>
                <strong className="text-fg">Open redirect:</strong> temuan MEDIUM hanya bila <code>Location</code> menunjuk host canary.
              </li>
              <li>
                <strong className="text-fg">IDOR/BOLA:</strong> temuan HIGH hanya bila marker akun A benar-benar terbaca oleh akun B.
              </li>
              <li>
                <strong className="text-fg">Platform:</strong> temuan LOW/MEDIUM untuk disclosure Firebase/OIDC yang konkret.
              </li>
              <li>
                <strong className="text-fg">Nuclei:</strong> temuan mengikuti severity templat; tag intrusive/fuzz/file dimatikan dan
                interactsh tidak dipakai.
              </li>
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Tautan</h2>
            <div className="space-y-2 text-[11px]">
              <Link href="/scans" className="flex items-center gap-2 text-accent hover:underline">
                <Radar className="h-3.5 w-3.5" /> Riwayat pemindaian
              </Link>
              <Link href="/settings" className="flex items-center gap-2 text-accent hover:underline">
                <Lock className="h-3.5 w-3.5" /> Pengaturan akun
              </Link>
              <Link href="/users" className="flex items-center gap-2 text-accent hover:underline">
                <Users className="h-3.5 w-3.5" /> Manajemen pengguna
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}