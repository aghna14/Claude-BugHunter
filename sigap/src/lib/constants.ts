export const OPEN_VULN_STATUSES = ["NEW", "TRIAGE", "IN_PROGRESS"] as const;

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const;

export const SEVERITY_META: Record<
  string,
  { label: string; short: string; color: string; className: string; dot: string; rank: number }
> = {
  CRITICAL: { label: "Kritis", short: "Kritis", color: "#f43f5e", className: "bg-rose-500/10 text-rose-500 ring-rose-500/20 dark:text-rose-400", dot: "bg-rose-500", rank: 0 },
  HIGH: { label: "Tinggi", short: "Tinggi", color: "#fb923c", className: "bg-orange-500/10 text-orange-600 ring-orange-500/20 dark:text-orange-400", dot: "bg-orange-500", rank: 1 },
  MEDIUM: { label: "Sedang", short: "Sedang", color: "#eab308", className: "bg-yellow-500/10 text-yellow-600 ring-yellow-500/20 dark:text-yellow-400", dot: "bg-yellow-500", rank: 2 },
  LOW: { label: "Rendah", short: "Rendah", color: "#38bdf8", className: "bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400", dot: "bg-sky-500", rank: 3 },
  INFO: { label: "Informasi", short: "Info", color: "#94a3b8", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400", dot: "bg-slate-400", rank: 4 },
};

export const VULN_STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  NEW: { label: "Baru", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400", dot: "bg-indigo-500" },
  TRIAGE: { label: "Triase", className: "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400", dot: "bg-amber-500" },
  IN_PROGRESS: { label: "Diperbaiki", className: "bg-blue-500/10 text-blue-600 ring-blue-500/20 dark:text-blue-400", dot: "bg-blue-500" },
  REMEDIATED: { label: "Selesai Diperbaiki", className: "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-400", dot: "bg-violet-500" },
  VERIFIED: { label: "Terverifikasi", className: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400", dot: "bg-emerald-500" },
  CLOSED: { label: "Ditutup", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400", dot: "bg-slate-400" },
  ACCEPTED: { label: "Risiko Diterima", className: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/20 dark:text-zinc-400", dot: "bg-zinc-400" },
};

/** Where a vulnerability record originated. `EXTERNAL` = imported from an uploaded third-party report. */
export const VULN_SOURCE_META: Record<string, { label: string; short: string; className: string }> = {
  MANUAL: { label: "Temuan manual", short: "Manual", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400" },
  SCAN: { label: "Pemindai internal", short: "Internal", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400" },
  EXTERNAL: { label: "Pemindaian eksternal", short: "Eksternal", className: "bg-teal-500/10 text-teal-600 ring-teal-500/20 dark:text-teal-400" },
};

export const APP_STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  DRAFT: { label: "Draf", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400", dot: "bg-slate-400" },
  SUBMITTED: { label: "Diajukan", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400", dot: "bg-indigo-500" },
  REVIEW: { label: "Direview", className: "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400", dot: "bg-amber-500" },
  REVISION: { label: "Perlu Perbaikan", className: "bg-orange-500/10 text-orange-600 ring-orange-500/20 dark:text-orange-400", dot: "bg-orange-500" },
  APPROVED: { label: "Disetujui", className: "bg-teal-500/10 text-teal-600 ring-teal-500/20 dark:text-teal-400", dot: "bg-teal-500" },
  REJECTED: { label: "Ditolak", className: "bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400", dot: "bg-rose-500" },
  CERTIFIED: { label: "Tersertifikasi", className: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400", dot: "bg-emerald-500" },
  SUSPENDED: { label: "Ditangguhkan", className: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/20 dark:text-zinc-400", dot: "bg-zinc-400" },
};

export const ASSESSMENT_STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  PLANNING: { label: "Perencanaan", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400", dot: "bg-slate-400" },
  ONGOING: { label: "Berlangsung", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400", dot: "bg-indigo-500" },
  COMPLETED: { label: "Selesai", className: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400", dot: "bg-emerald-500" },
};

export const SCAN_STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  QUEUED: { label: "Antrean", className: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400", dot: "bg-slate-400" },
  RUNNING: { label: "Berjalan", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400", dot: "bg-indigo-500 animate-pulse" },
  DONE: { label: "Selesai", className: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400", dot: "bg-emerald-500" },
  FAILED: { label: "Gagal", className: "bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400", dot: "bg-rose-500" },
  CANCELLED: { label: "Dibatalkan", className: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/20 dark:text-zinc-400", dot: "bg-zinc-400" },
};

export const SCAN_PROFILE_META: Record<string, { label: string; description: string; usesCbh: boolean }> = {
  PASSIVE: {
    label: "Pasif",
    description: "Header keamanan, cookie, banner, dan TLS. Cepat dan minim dampak.",
    usesCbh: false,
  },
  STANDARD: {
    label: "Standar",
    description: "Pasif + berkas sensitif, CORS, kebocoran error, dan metode HTTP.",
    usesCbh: false,
  },
  DEEP: {
    label: "Mendalam",
    description:
      "Standar + pemetaan permukaan Claude-BugHunter + modul konfirmasi (kredensial, platform, OpenAPI auth, open redirect, IDOR/BOLA bila diaktifkan).",
    usesCbh: true,
  },
};

export const EXTERNAL_SCAN_TOOL_META: Record<string, { label: string; hint: string }> = {
  ACUNETIX: { label: "Acunetix", hint: "Laporan Acunetix (PDF/HTML/XML)" },
  NESSUS: { label: "Tenable Nessus", hint: "Ekspor Tenable Nessus (.nessus/PDF)" },
  BURP: { label: "Burp Suite", hint: "HTML/XML report Burp Scanner" },
  ZAP: { label: "OWASP ZAP", hint: "HTML/XML report ZAP" },
  OPENVAS: { label: "OpenVAS / Greenbone", hint: "Laporan Greenbone" },
  QUALYS: { label: "Qualys", hint: "Laporan Qualys VM" },
  NIKTO: { label: "Nikto", hint: "Keluaran teks/JSON Nikto" },
  OTHER: { label: "Lainnya", hint: "Alat pemindai lain" },
};

/** Batas ukuran satu berkas hasil pemindaian eksternal (15 MB). */
export const EXTERNAL_SCAN_MAX_BYTES = 15 * 1024 * 1024;

/** Nilai atribut `accept` untuk input berkas hasil pemindaian eksternal. */
export const EXTERNAL_SCAN_ACCEPT = ".pdf,.html,.htm,.xml,.nessus,.json,.csv,.txt,.zip";

export const ROLE_META: Record<string, { label: string; className: string }> = {
  SUPER_ADMIN: { label: "Super Admin", className: "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-400" },
  ADMIN: { label: "Administrator", className: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400" },
  AUDITOR: { label: "Auditor", className: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400" },
  OPD: { label: "Operator OPD", className: "bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400" },
};

export const APP_TYPE_META: Record<string, { label: string }> = {
  WEBSITE: { label: "Website" },
  APLIKASI_API: { label: "Aplikasi / API" },
  MOBILE: { label: "Mobile" },
};

export const APP_ENV_META: Record<string, { label: string }> = {
  PRODUCTION: { label: "Produksi" },
  STAGING: { label: "Staging" },
  DEVELOPMENT: { label: "Development" },
};

export const ASSESSMENT_TYPE_META: Record<string, { label: string }> = {
  PENTEST: { label: "Penetration Test" },
  VULNERABILITY_ASSESSMENT: { label: "Vulnerability Assessment" },
  CODE_REVIEW: { label: "Code Review" },
};

export const DATA_CLASS_META: Record<string, { label: string; className: string }> = {
  PUBLIK: { label: "Publik", className: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  TERBATAS: { label: "Terbatas", className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  RAHASIA: { label: "Rahasia", className: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
};

export const SLA_DAYS: Record<string, number> = { CRITICAL: 7, HIGH: 14, MEDIUM: 30, LOW: 60, INFO: 90 };

export const OWASP_CATEGORIES = [
  "A01:2021 Broken Access Control",
  "A02:2021 Cryptographic Failures",
  "A03:2021 Injection",
  "A04:2021 Insecure Design",
  "A05:2021 Security Misconfiguration",
  "A06:2021 Vulnerable and Outdated Components",
  "A07:2021 Identification and Authentication Failures",
  "A08:2021 Software and Data Integrity Failures",
  "A09:2021 Security Logging and Monitoring Failures",
  "A10:2021 Server-Side Request Forgery (SSRF)",
];

export const NAV_SECTIONS = [
  {
    label: "Manajemen",
    items: [
      { href: "/", label: "Dashboard", icon: "dashboard" },
      { href: "/vulnerabilities", label: "Kerentanan", icon: "shield-alert" },
      { href: "/applications", label: "Aplikasi OPD", icon: "boxes" },
      { href: "/submissions", label: "Pengajuan", icon: "inbox" },
    ],
  },
  {
    label: "Keamanan",
    items: [
      { href: "/scans", label: "Pemindaian", icon: "radar" },
      { href: "/external-scans", label: "Pemindaian Eksternal", icon: "upload" },
      { href: "/assessments", label: "Asesmen", icon: "scan" },
      { href: "/certificates", label: "Sertifikat", icon: "award" },
      { href: "/opds", label: "Perangkat Daerah", icon: "building" },
    ],
  },
  {
    label: "Laporan & Sistem",
    items: [
      { href: "/reports", label: "Laporan", icon: "file-text" },
      { href: "/users", label: "Pengguna", icon: "users" },
      { href: "/settings", label: "Pengaturan", icon: "settings" },
      { href: "/settings/scanner", label: "Konfigurasi Pemindai", icon: "sliders" },
      { href: "/settings/tte", label: "Konfigurasi TTE", icon: "signature" },
    ],
  },
];

export const STATUS_ORDER = ["NEW", "TRIAGE", "IN_PROGRESS", "REMEDIATED", "VERIFIED", "CLOSED", "ACCEPTED"];