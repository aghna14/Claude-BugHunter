import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import {
  APP_ENV_META,
  APP_TYPE_META,
  ASSESSMENT_TYPE_META,
  EXTERNAL_SCAN_TOOL_META,
  SCAN_PROFILE_META,
  SCAN_STATUS_META,
  SEVERITY_META,
  VULN_STATUS_META,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { PdfBrandLogo } from "@/lib/pdf/brand-logo";

const C = {
  ink: "#0f172a",
  body: "#334155",
  muted: "#64748b",
  line: "#e2e8f0",
  soft: "#f8fafc",
  brand: "#4f46e5",
  brandSoft: "#eef2ff",
  ok: "#059669",
  warn: "#d97706",
  danger: "#e11d48",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingBottom: 46,
    paddingHorizontal: 34,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: C.body,
    backgroundColor: "#ffffff",
  },
  topBand: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logoWrap: { marginRight: 8 },
  brandName: { fontFamily: "Helvetica-Bold", fontSize: 12, color: C.ink, letterSpacing: 0.4 },
  brandSub: { fontSize: 6.5, color: C.muted, letterSpacing: 1.2, marginTop: 1 },
  metaRight: { alignItems: "flex-end" },
  metaLine: { fontSize: 7, color: C.muted },
  docTitle: { fontSize: 17, fontFamily: "Helvetica-Bold", color: C.ink, marginBottom: 3 },
  docSub: { fontSize: 8.5, color: C.muted, marginBottom: 12 },
  divider: { height: 1, backgroundColor: C.line, marginBottom: 12 },
  chipsRow: { flexDirection: "row", marginBottom: 12 },
  chip: {
    fontSize: 7,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 9,
    marginRight: 5,
    backgroundColor: C.brandSoft,
    color: C.brand,
    fontFamily: "Helvetica-Bold",
  },
  section: { marginBottom: 12 },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
    marginBottom: 5,
    paddingBottom: 3,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  para: { fontSize: 8.5, lineHeight: 1.55, color: C.body },
  grid2: { flexDirection: "row", flexWrap: "wrap" },
  kv: { width: "50%", marginBottom: 7, paddingRight: 10 },
  kvLabel: { fontSize: 6.5, color: C.muted, letterSpacing: 0.6, marginBottom: 1.5, textTransform: "uppercase" },
  kvValue: { fontSize: 8.5, color: C.ink },
  table: { marginTop: 2, borderWidth: 1, borderColor: C.line, borderRadius: 4 },
  thead: { flexDirection: "row", backgroundColor: C.soft, borderBottomWidth: 1, borderBottomColor: C.line },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line },
  trLast: { flexDirection: "row" },
  th: { fontSize: 6.5, fontFamily: "Helvetica-Bold", color: C.muted, paddingVertical: 4, paddingHorizontal: 5, textTransform: "uppercase", letterSpacing: 0.5 },
  td: { fontSize: 7.5, color: C.body, paddingVertical: 4.5, paddingHorizontal: 5 },
  tdStrong: { fontSize: 7.5, color: C.ink, paddingVertical: 4.5, paddingHorizontal: 5, fontFamily: "Helvetica-Bold" },
  badge: { fontSize: 6.5, fontFamily: "Helvetica-Bold", paddingVertical: 2, paddingHorizontal: 5, borderRadius: 7 },
  callout: { borderLeftWidth: 2.5, paddingLeft: 8, paddingVertical: 5, marginBottom: 8 },
  calloutTitle: { fontSize: 8.5, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  finding: { borderWidth: 1, borderColor: C.line, borderRadius: 4, padding: 8, marginBottom: 8, backgroundColor: "#ffffff" },
  findingHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 3 },
  findingTitle: { fontSize: 8.8, fontFamily: "Helvetica-Bold", color: C.ink, flex: 1, paddingRight: 8 },
  code: { fontFamily: "Courier", fontSize: 7, color: C.muted, marginBottom: 4 },
  footer: {
    position: "absolute",
    bottom: 22,
    left: 34,
    right: 34,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: C.line,
    paddingTop: 6,
  },
  footerText: { fontSize: 6.5, color: C.muted },
  statBox: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 4, padding: 7, marginRight: 6, backgroundColor: C.soft },
  statBoxLast: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 4, padding: 7, backgroundColor: C.soft },
  statValue: { fontSize: 13, fontFamily: "Helvetica-Bold", color: C.ink },
  statLabel: { fontSize: 6, color: C.muted, marginTop: 1, textTransform: "uppercase", letterSpacing: 0.5 },
  emptyText: { fontSize: 8, color: C.muted, fontStyle: "italic" },
});

function sevColor(sev: string) {
  return SEVERITY_META[sev]?.color ?? C.muted;
}

function severityBadge(sev: string) {
  const color = sevColor(sev);
  return (
    <Text style={[s.badge, { color, backgroundColor: `${color}18` }]}>{SEVERITY_META[sev]?.label ?? sev}</Text>
  );
}

function Header({ title, subtitle, meta = [] }: { title: string; subtitle?: string; meta?: string[] }) {
  return (
    <>
      <View style={s.topBand}>
        <View style={s.brandRow}>
          <View style={s.logoWrap}>
            <PdfBrandLogo size={24} />
          </View>
          <View>
            <Text style={s.brandName}>LINMAS CIAMIS</Text>
            <Text style={s.brandSub}>DINAS KOMUNIKASI DAN INFORMATIKA</Text>
          </View>
        </View>
        <View style={s.metaRight}>
          {meta.map((m, i) => (
            <Text key={i} style={s.metaLine}>
              {m}
            </Text>
          ))}
        </View>
      </View>
      <Text style={s.docTitle}>{title}</Text>
      {subtitle ? <Text style={s.docSub}>{subtitle}</Text> : null}
      <View style={s.divider} />
    </>
  );
}

function Footer({ label }: { label: string }) {
  return (
    <View style={s.footer} fixed>
      <Text style={s.footerText}>{label} · LINMAS — Sistem Informasi Gerbang Aplikasi &amp; Pengamanan</Text>
      <Text
        style={s.footerText}
        render={({ pageNumber, totalPages }) => `Halaman ${pageNumber} dari ${totalPages}`}
      />
    </View>
  );
}

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <View style={s.kv}>
      <Text style={s.kvLabel}>{label}</Text>
      <Text style={s.kvValue}>{value}</Text>
    </View>
  );
}

/* ----------------------------- Dokumen temuan ----------------------------- */

export type PdfVuln = {
  code: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  cvss: number | null;
  cwe: string | null;
  surface: string | null;
  description: string | null;
  impact: string | null;
  evidence: string | null;
  remediation: string | null;
  publishedAt: Date;
  dueDate: Date | null;
  application: { name: string; url: string | null; opd: { name: string } };
  assignee: { name: string } | null;
  source?: string | null;
  externalScan?: { tool: string } | null;
};

function sourceLabel(source?: string | null, tool?: string | null): string {
  if (source === "EXTERNAL") {
    const label = tool ? EXTERNAL_SCAN_TOOL_META[tool]?.label ?? tool : null;
    return `Pemindaian eksternal${label ? ` (${label})` : ""}`;
  }
  if (source === "SCAN") return "Pemindaian internal";
  return "Temuan manual";
}

export function VulnerabilityReportDoc({ vuln }: { vuln: PdfVuln }) {
  const color = sevColor(vuln.severity);
  return (
    <Document
      title={`Laporan Temuan ${vuln.code}`}
      author="Diskominfo Kabupaten Ciamis"
      subject={vuln.title}
      creator="LINMAS Ciamis"
    >
      <Page size="A4" style={s.page}>
        <Header
          title="Laporan Temuan Kerentanan"
          subtitle={`${vuln.application.name} — ${vuln.application.opd.name}`}
          meta={[`Kode: ${vuln.code}`, `Tanggal: ${formatDate(new Date())}`, "Klasifikasi: Terbatas"]}
        />

        <View style={s.chipsRow}>
          <Text style={[s.chip, { backgroundColor: `${color}18`, color }]}>{SEVERITY_META[vuln.severity]?.label}</Text>
          <Text style={s.chip}>{vuln.category}</Text>
          {vuln.cvss != null ? <Text style={s.chip}>CVSS {vuln.cvss.toFixed(1)}</Text> : null}
          {vuln.cwe ? <Text style={s.chip}>{vuln.cwe}</Text> : null}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Identitas Temuan</Text>
          <Text style={{ fontSize: 11, fontFamily: "Helvetica-Bold", color: C.ink, marginBottom: 8 }}>{vuln.title}</Text>
          <View style={s.grid2}>
            <KV label="Kode temuan" value={vuln.code} />
            <KV label="Severity" value={SEVERITY_META[vuln.severity]?.label ?? vuln.severity} />
            <KV label="Aplikasi" value={vuln.application.name} />
            <KV label="Perangkat daerah" value={vuln.application.opd.name} />
            <KV label="Endpoint / surface" value={vuln.surface ?? "—"} />
            <KV label="Kategori OWASP" value={vuln.category} />
            <KV label="Dipublikasikan" value={formatDate(vuln.publishedAt)} />
            <KV label="Tenggat SLA" value={formatDate(vuln.dueDate)} />
            <KV label="Penanggung jawab" value={vuln.assignee?.name ?? "Belum ditugaskan"} />
            <KV label="Status" value={vuln.status} />
            <KV label="Asal temuan" value={sourceLabel(vuln.source, vuln.externalScan?.tool)} />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Deskripsi Teknis</Text>
          <Text style={s.para}>{vuln.description || "Belum ada deskripsi teknis."}</Text>
        </View>

        <View style={[s.callout, { borderLeftColor: C.danger }]}>
          <Text style={[s.calloutTitle, { color: C.danger }]}>Dampak</Text>
          <Text style={s.para}>{vuln.impact || "Dampak belum dianalisis."}</Text>
        </View>

        {vuln.evidence ? (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Bukti Teknis (Evidence)</Text>
            <View style={{ backgroundColor: "#0f172a", borderRadius: 4, padding: 8 }}>
              <Text style={{ fontFamily: "Courier", fontSize: 7, color: "#e2e8f0", lineHeight: 1.45 }}>{vuln.evidence}</Text>
            </View>
          </View>
        ) : null}

        <View style={[s.callout, { borderLeftColor: C.ok }]}>
          <Text style={[s.calloutTitle, { color: C.ok }]}>Rekomendasi Perbaikan</Text>
          <Text style={s.para}>{vuln.remediation || "Rekomendasi perbaikan belum tersedia."}</Text>
        </View>

        <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 }}>
          <Text style={{ fontSize: 7, color: C.muted, lineHeight: 1.5 }}>
            Dokumen ini dihasilkan otomatis oleh LINMAS Ciamis. Temuan bersifat terbatas dan hanya boleh digunakan untuk
            perbaikan keamanan aplikasi. Pelaporan temuan kepada pihak ketiga harus memperoleh persetujuan Diskominfo.
          </Text>
        </View>

        <Footer label={`Laporan temuan ${vuln.code}`} />
      </Page>
    </Document>
  );
}

/* --------------------------- Daftar kerentanan ---------------------------- */

export function VulnerabilitiesReportDoc({
  items,
  filters,
  summary,
}: {
  items: PdfVuln[];
  filters: { label: string; value: string }[];
  summary: { total: number; critical: number; high: number; open: number };
}) {
  return (
    <Document title="Rekapitulasi Kerentanan" author="Diskominfo Kabupaten Ciamis" creator="LINMAS Ciamis">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Header
          title="Rekapitulasi Kerentanan Aplikasi OPD"
          subtitle={filters.map((f) => `${f.label}: ${f.value}`).join("  ·  ") || "Seluruh temuan tercatat"}
          meta={[`Dicetak: ${formatDate(new Date())}`, "LINMAS Ciamis"]}
        />
        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          <View style={s.statBox}>
            <Text style={s.statValue}>{summary.total}</Text>
            <Text style={s.statLabel}>Total temuan</Text>
          </View>
          <View style={s.statBox}>
            <Text style={[s.statValue, { color: C.danger }]}>{summary.critical}</Text>
            <Text style={s.statLabel}>Kritis</Text>
          </View>
          <View style={s.statBox}>
            <Text style={[s.statValue, { color: C.warn }]}>{summary.high}</Text>
            <Text style={s.statLabel}>Tinggi</Text>
          </View>
          <View style={s.statBoxLast}>
            <Text style={[s.statValue, { color: C.brand }]}>{summary.open}</Text>
            <Text style={s.statLabel}>Masih terbuka</Text>
          </View>
        </View>

        <View style={s.table}>
          <View style={s.thead} fixed>
            <Text style={[s.th, { width: 56 }]}>Severity</Text>
            <Text style={[s.th, { width: 38 }]}>CVSS</Text>
            <Text style={[s.th, { width: 62 }]}>Kode</Text>
            <Text style={[s.th, { flex: 1 }]}>Temuan</Text>
            <Text style={[s.th, { width: 120 }]}>Aplikasi</Text>
            <Text style={[s.th, { width: 100 }]}>OPD</Text>
            <Text style={[s.th, { width: 58 }]}>Status</Text>
            <Text style={[s.th, { width: 52 }]}>Tenggat</Text>
          </View>
          {items.length === 0 ? (
            <View style={s.trLast}>
              <Text style={[s.td, { width: "100%" }]}>Tidak ada temuan pada filter ini.</Text>
            </View>
          ) : (
            items.map((v, i) => (
              <View key={v.code} style={i === items.length - 1 ? s.trLast : s.tr} wrap={false}>
                <View style={{ width: 56, paddingVertical: 4, paddingHorizontal: 5, alignItems: "flex-start" }}>
                  {severityBadge(v.severity)}
                </View>
                <Text style={[s.td, { width: 38 }]}>{v.cvss != null ? v.cvss.toFixed(1) : "—"}</Text>
                <Text style={[s.td, { width: 62, fontFamily: "Courier", fontSize: 6.5 }]}>{v.code}</Text>
                <Text style={[s.tdStrong, { flex: 1 }]}>{v.title}</Text>
                <Text style={[s.td, { width: 120 }]}>{v.application.name}</Text>
                <Text style={[s.td, { width: 100 }]}>{v.application.opd.name}</Text>
                <Text style={[s.td, { width: 58 }]}>{v.status}</Text>
                <Text style={[s.td, { width: 52 }]}>{formatDate(v.dueDate, "dd/MM/yy")}</Text>
              </View>
            ))
          )}
        </View>

        <Footer label="Rekapitulasi kerentanan" />
      </Page>
    </Document>
  );
}

/* ------------------------------ Laporan aplikasi --------------------------- */

export type PdfExternalScan = {
  code: string;
  title: string;
  tool: string;
  scanDate: Date | null;
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
  riskScore: number | null;
  notes: string | null;
  fileName: string;
  fileSize: number;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

export type PdfApp = {
  name: string;
  description: string | null;
  url: string | null;
  type: string;
  environment: string;
  status: string;
  techStack: string | null;
  dataClass: string | null;
  picName: string | null;
  picPhone: string | null;
  createdAt: Date;
  opd: { name: string; code: string };
  certificate: { code: string; status: string; issuedAt: Date; expiresAt: Date } | null;
  assessments: { code: string; title: string; type: string; status: string; riskScore: number | null; completedAt: Date | null }[];
  vulnerabilities: PdfVuln[];
  externalScans: PdfExternalScan[];
};

function fileSizeKb(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ApplicationReportDoc({ app }: { app: PdfApp }) {
  const open = app.vulnerabilities.filter((v) => ["NEW", "TRIAGE", "IN_PROGRESS"].includes(v.status));
  const fixed = app.vulnerabilities.filter((v) => ["REMEDIATED", "VERIFIED", "CLOSED"].includes(v.status));
  const compliance = app.vulnerabilities.length ? Math.round((fixed.length / app.vulnerabilities.length) * 100) : 100;
  const critical = open.filter((v) => v.severity === "CRITICAL").length;
  const high = open.filter((v) => v.severity === "HIGH").length;

  return (
    <Document
      title={`Laporan Keamanan ${app.name}`}
      author="Diskominfo Kabupaten Ciamis"
      subject={`Asesmen keamanan aplikasi ${app.name}`}
      creator="LINMAS Ciamis"
    >
      <Page size="A4" style={s.page}>
        <Header
          title="Laporan Keamanan Aplikasi"
          subtitle={`${app.name} — ${app.opd.name}`}
          meta={[`Tanggal: ${formatDate(new Date())}`, `Status: ${app.status}`, "Klasifikasi: Terbatas"]}
        />

        <View style={s.section}>
          <Text style={s.sectionTitle}>Profil Aplikasi</Text>
          <View style={s.grid2}>
            <KV label="Nama aplikasi" value={app.name} />
            <KV label="Perangkat daerah" value={app.opd.name} />
            <KV label="Jenis" value={APP_TYPE_META[app.type]?.label ?? app.type} />
            <KV label="Lingkungan" value={APP_ENV_META[app.environment]?.label ?? app.environment} />
            <KV label="URL" value={app.url ?? "—"} />
            <KV label="Teknologi" value={app.techStack ?? "—"} />
            <KV label="Klasifikasi data" value={app.dataClass ?? "—"} />
            <KV label="Penanggung jawab" value={app.picName ?? "—"} />
            <KV label="Kontak PIC" value={app.picPhone ?? "—"} />
            <KV label="Terdaftar" value={formatDate(app.createdAt)} />
          </View>
        </View>

        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          <View style={s.statBox}>
            <Text style={s.statValue}>{app.vulnerabilities.length}</Text>
            <Text style={s.statLabel}>Total temuan</Text>
          </View>
          <View style={s.statBox}>
            <Text style={[s.statValue, { color: C.danger }]}>{critical}</Text>
            <Text style={s.statLabel}>Kritis terbuka</Text>
          </View>
          <View style={s.statBox}>
            <Text style={[s.statValue, { color: C.warn }]}>{high}</Text>
            <Text style={s.statLabel}>Tinggi terbuka</Text>
          </View>
          <View style={s.statBoxLast}>
            <Text style={[s.statValue, { color: C.ok }]}>{compliance}%</Text>
            <Text style={s.statLabel}>Kepatuhan perbaikan</Text>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Deskripsi</Text>
          <Text style={s.para}>{app.description || "Belum ada deskripsi aplikasi."}</Text>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Ringkasan Asesmen</Text>
          {app.assessments.length === 0 ? (
            <Text style={s.emptyText}>Belum ada asesmen keamanan tercatat.</Text>
          ) : (
            <View style={s.table}>
              <View style={s.thead}>
                <Text style={[s.th, { width: 70 }]}>Kode</Text>
                <Text style={[s.th, { flex: 1 }]}>Judul</Text>
                <Text style={[s.th, { width: 100 }]}>Jenis</Text>
                <Text style={[s.th, { width: 60 }]}>Status</Text>
                <Text style={[s.th, { width: 40 }]}>Risiko</Text>
                <Text style={[s.th, { width: 60 }]}>Selesai</Text>
              </View>
              {app.assessments.map((a, i) => (
                <View key={a.code} style={i === app.assessments.length - 1 ? s.trLast : s.tr} wrap={false}>
                  <Text style={[s.td, { width: 70, fontFamily: "Courier", fontSize: 6.5 }]}>{a.code}</Text>
                  <Text style={[s.td, { flex: 1 }]}>{a.title}</Text>
                  <Text style={[s.td, { width: 100 }]}>{ASSESSMENT_TYPE_META[a.type]?.label ?? a.type}</Text>
                  <Text style={[s.td, { width: 60 }]}>{a.status}</Text>
                  <Text style={[s.td, { width: 40 }]}>{a.riskScore ?? "—"}</Text>
                  <Text style={[s.td, { width: 60 }]}>{formatDate(a.completedAt, "dd/MM/yy")}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Pemindaian Eksternal ({app.externalScans.length})</Text>
          {app.externalScans.length === 0 ? (
            <Text style={s.emptyText}>Belum ada hasil pemindaian pihak ketiga yang diunggah.</Text>
          ) : (
            <>
              <View style={s.table}>
                <View style={s.thead}>
                  <Text style={[s.th, { width: 62 }]}>Kode</Text>
                  <Text style={[s.th, { flex: 1 }]}>Laporan</Text>
                  <Text style={[s.th, { width: 78 }]}>Alat</Text>
                  <Text style={[s.th, { width: 52 }]}>Tanggal</Text>
                  <Text style={[s.th, { width: 40 }]}>Kritis</Text>
                  <Text style={[s.th, { width: 40 }]}>Tinggi</Text>
                  <Text style={[s.th, { width: 36 }]}>Total</Text>
                </View>
                {app.externalScans.map((e, i) => (
                  <View key={e.code} style={i === app.externalScans.length - 1 ? s.trLast : s.tr} wrap={false}>
                    <Text style={[s.td, { width: 62, fontFamily: "Courier", fontSize: 6.5 }]}>{e.code}</Text>
                    <Text style={[s.tdStrong, { flex: 1 }]}>{e.title}</Text>
                    <Text style={[s.td, { width: 78 }]}>{EXTERNAL_SCAN_TOOL_META[e.tool]?.label ?? e.tool}</Text>
                    <Text style={[s.td, { width: 52 }]}>{formatDate(e.scanDate, "dd/MM/yy")}</Text>
                    <Text style={[s.td, { width: 40, color: e.criticalCount ? C.danger : undefined }]}>{e.criticalCount}</Text>
                    <Text style={[s.td, { width: 40, color: e.highCount ? C.warn : undefined }]}>{e.highCount}</Text>
                    <Text style={[s.td, { width: 36 }]}>{e.findingsCount}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: 7, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>
                Berkas asli: {app.externalScans.map((e) => `${e.fileName} (${fileSizeKb(e.fileSize)})`).join(", ")}.
                Lampiran PDF pihak ketiga digabungkan di bagian akhir dokumen ini.
              </Text>
              {app.externalScans
                .filter((e) => e.notes)
                .map((e) => (
                  <Text key={`note-${e.code}`} style={{ fontSize: 7.5, color: C.body, marginTop: 3, lineHeight: 1.5 }}>
                    <Text style={{ fontFamily: "Helvetica-Bold", color: C.ink }}>{e.code}: </Text>
                    {e.notes}
                  </Text>
                ))}
            </>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Temuan Keamanan ({app.vulnerabilities.length})</Text>
          {app.vulnerabilities.length === 0 ? (
            <Text style={s.emptyText}>Tidak ada temuan keamanan tercatat.</Text>
          ) : (
            app.vulnerabilities.map((v) => (
              <View key={v.code} style={s.finding} wrap={false}>
                <View style={s.findingHead}>
                  <Text style={s.findingTitle}>{v.title}</Text>
                  {severityBadge(v.severity)}
                </View>
                <Text style={s.code}>
                  {v.code} · {v.category} {v.cvss != null ? `· CVSS ${v.cvss.toFixed(1)}` : ""} · {v.status}
                  {v.source === "EXTERNAL" ? " · Eksternal" : ""}
                </Text>
                <Text style={s.para}>{v.description || "Tidak ada deskripsi."}</Text>
                {v.remediation ? (
                  <Text style={[s.para, { marginTop: 3, color: C.ok }]}>Rekomendasi: {v.remediation}</Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        <Footer label={`Laporan aplikasi ${app.name}`} />
      </Page>
    </Document>
  );
}

/* ---------------------------- Inventaris aplikasi -------------------------- */

export type PdfAppRow = {
  name: string;
  url: string | null;
  type: string;
  environment: string;
  status: string;
  opd: { name: string };
  certificate: { status: string; expiresAt: Date } | null;
  _count: { vulnerabilities: number };
};

export function ApplicationsInventoryDoc({ items, summary }: { items: PdfAppRow[]; summary: Record<string, number> }) {
  return (
    <Document title="Inventaris Aplikasi OPD" author="Diskominfo Kabupaten Ciamis" creator="LINMAS Ciamis">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Header
          title="Inventaris Aplikasi Perangkat Daerah"
          subtitle={`${items.length} aplikasi terdaftar · ${summary.certified} tersertifikasi`}
          meta={[`Dicetak: ${formatDate(new Date())}`, "LINMAS Ciamis"]}
        />
        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          {[
            { label: "Total aplikasi", value: summary.total },
            { label: "Tersertifikasi", value: summary.certified },
            { label: "Dalam proses", value: summary.inProcess },
            { label: "Perlu perbaikan", value: summary.revision },
            { label: "Temuan aktif", value: summary.openVulns },
          ].map((st, i, arr) => (
            <View key={st.label} style={i === arr.length - 1 ? s.statBoxLast : s.statBox}>
              <Text style={s.statValue}>{st.value}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
            </View>
          ))}
        </View>

        <View style={s.table}>
          <View style={s.thead} fixed>
            <Text style={[s.th, { flex: 1 }]}>Aplikasi</Text>
            <Text style={[s.th, { width: 140 }]}>Perangkat Daerah</Text>
            <Text style={[s.th, { width: 62 }]}>Jenis</Text>
            <Text style={[s.th, { width: 60 }]}>Lingkungan</Text>
            <Text style={[s.th, { width: 70 }]}>Status</Text>
            <Text style={[s.th, { width: 52 }]}>Temuan</Text>
            <Text style={[s.th, { width: 68 }]}>Sertifikat</Text>
            <Text style={[s.th, { width: 58 }]}>Berlaku</Text>
          </View>
          {items.map((a, i) => (
            <View key={`${a.name}-${i}`} style={i === items.length - 1 ? s.trLast : s.tr} wrap={false}>
              <View style={{ flex: 1, paddingVertical: 4, paddingHorizontal: 5 }}>
                <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: C.ink }}>{a.name}</Text>
                <Text style={{ fontSize: 6, color: C.muted }}>{a.url?.replace(/^https?:\/\//, "") ?? "—"}</Text>
              </View>
              <Text style={[s.td, { width: 140 }]}>{a.opd.name}</Text>
              <Text style={[s.td, { width: 62 }]}>{APP_TYPE_META[a.type]?.label ?? a.type}</Text>
              <Text style={[s.td, { width: 60 }]}>{APP_ENV_META[a.environment]?.label ?? a.environment}</Text>
              <Text style={[s.td, { width: 70 }]}>{a.status}</Text>
              <Text style={[s.td, { width: 52 }]}>{a._count.vulnerabilities}</Text>
              <Text style={[s.td, { width: 68 }]}>{a.certificate?.status ?? "—"}</Text>
              <Text style={[s.td, { width: 58 }]}>{formatDate(a.certificate?.expiresAt, "dd/MM/yy")}</Text>
            </View>
          ))}
        </View>

        <Footer label="Inventaris aplikasi" />
      </Page>
    </Document>
  );
}

/* ------------------------------ Daftar sertifikat ------------------------- */

export type PdfCertRow = {
  code: string;
  status: string;
  issuedAt: Date;
  expiresAt: Date;
  verificationCount: number;
  application: { name: string; opd: { name: string } };
};

export function CertificatesReportDoc({ items, summary }: { items: PdfCertRow[]; summary: Record<string, number> }) {
  return (
    <Document title="Rekapitulasi Sertifikat Keamanan" author="Diskominfo Kabupaten Ciamis" creator="LINMAS Ciamis">
      <Page size="A4" style={s.page}>
        <Header
          title="Rekapitulasi Sertifikat Keamanan"
          subtitle="Sertifikasi aplikasi perangkat daerah Kabupaten Ciamis"
          meta={[`Dicetak: ${formatDate(new Date())}`, "LINMAS Ciamis"]}
        />
        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          {[
            { label: "Aktif", value: summary.active },
            { label: "Kedaluwarsa", value: summary.expired },
            { label: "Dicabut", value: summary.revoked },
            { label: "Total verifikasi", value: summary.verifications },
          ].map((st, i, arr) => (
            <View key={st.label} style={i === arr.length - 1 ? s.statBoxLast : s.statBox}>
              <Text style={s.statValue}>{st.value}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
            </View>
          ))}
        </View>

        <View style={s.table}>
          <View style={s.thead} fixed>
            <Text style={[s.th, { width: 78 }]}>Kode</Text>
            <Text style={[s.th, { flex: 1 }]}>Aplikasi</Text>
            <Text style={[s.th, { width: 120 }]}>Perangkat Daerah</Text>
            <Text style={[s.th, { width: 56 }]}>Status</Text>
            <Text style={[s.th, { width: 56 }]}>Terbit</Text>
            <Text style={[s.th, { width: 56 }]}>Berlaku</Text>
            <Text style={[s.th, { width: 42 }]}>QR</Text>
          </View>
          {items.map((c, i) => (
            <View key={c.code} style={i === items.length - 1 ? s.trLast : s.tr} wrap={false}>
              <Text style={[s.td, { width: 78, fontFamily: "Courier", fontSize: 6.5 }]}>{c.code}</Text>
              <Text style={[s.tdStrong, { flex: 1 }]}>{c.application.name}</Text>
              <Text style={[s.td, { width: 120 }]}>{c.application.opd.name}</Text>
              <Text style={[s.td, { width: 56, color: c.status === "ACTIVE" ? C.ok : C.danger }]}>{c.status}</Text>
              <Text style={[s.td, { width: 56 }]}>{formatDate(c.issuedAt, "dd/MM/yy")}</Text>
              <Text style={[s.td, { width: 56 }]}>{formatDate(c.expiresAt, "dd/MM/yy")}</Text>
              <Text style={[s.td, { width: 42 }]}>{c.verificationCount}</Text>
            </View>
          ))}
        </View>

        <Footer label="Rekapitulasi sertifikat" />
      </Page>
    </Document>
  );
}

/* --------------------------- Laporan pemindaian --------------------------- */

export type PdfScanFinding = {
  code: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  cwe: string | null;
  surface: string | null;
  description: string | null;
  evidence: string | null;
  remediation: string | null;
};

export type PdfScanJob = {
  code: string;
  target: string;
  profile: string;
  engine: string;
  status: string;
  findingsCount: number;
  durationMs: number | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  error: string | null;
  triggeredBy: { name: string } | null;
  application: { name: string; url: string | null; opd: { name: string } };
  vulnerabilities: PdfScanFinding[];
};

export function ScanReportDoc({ job }: { job: PdfScanJob }) {
  const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  for (const v of job.vulnerabilities) counts[v.severity] = (counts[v.severity] ?? 0) + 1;

  const profile = SCAN_PROFILE_META[job.profile];
  const statusLabel = SCAN_STATUS_META[job.status]?.label ?? job.status;
  const duration = job.durationMs != null ? `${(job.durationMs / 1000).toFixed(1)} detik` : "—";
  const candidates = job.vulnerabilities.filter((v) => v.severity === "INFO").length;

  const stats = [
    { label: "Total temuan", value: job.vulnerabilities.length, color: C.ink },
    { label: "Kritis", value: counts.CRITICAL, color: C.danger },
    { label: "Tinggi", value: counts.HIGH, color: C.warn },
    { label: "Sedang", value: counts.MEDIUM, color: "#ca8a04" },
    { label: "Rendah", value: counts.LOW, color: "#0284c7" },
    { label: "Informasi", value: counts.INFO, color: C.muted },
  ];

  return (
    <Document
      title={`Laporan Pemindaian ${job.code}`}
      author="Diskominfo Kabupaten Ciamis"
      subject={`Pemindaian keamanan ${job.application.name}`}
      creator="LINMAS Ciamis"
    >
      <Page size="A4" style={s.page}>
        <Header
          title="Laporan Pemindaian Keamanan"
          subtitle={`${job.application.name} — ${job.application.opd.name}`}
          meta={[`Kode: ${job.code}`, `Tanggal: ${formatDate(new Date())}`, "Klasifikasi: Terbatas"]}
        />

        <View style={s.chipsRow}>
          <Text style={s.chip}>{statusLabel}</Text>
          <Text style={s.chip}>{profile?.label ?? job.profile}</Text>
          <Text style={s.chip}>{job.engine}</Text>
        </View>

        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          {stats.map((st, i) => (
            <View key={st.label} style={i === stats.length - 1 ? s.statBoxLast : s.statBox}>
              <Text style={[s.statValue, { color: st.color }]}>{st.value}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
            </View>
          ))}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Detail Pekerjaan</Text>
          <View style={s.grid2}>
            <KV label="Kode pemindaian" value={job.code} />
            <KV label="Status" value={statusLabel} />
            <KV label="Target" value={job.target} />
            <KV label="Profil" value={profile?.label ?? job.profile} />
            <KV label="Mesin" value={job.engine} />
            <KV label="Durasi" value={duration} />
            <KV label="Aplikasi" value={job.application.name} />
            <KV label="Perangkat daerah" value={job.application.opd.name} />
            <KV label="URL aplikasi" value={job.application.url ?? "—"} />
            <KV label="Dipicu oleh" value={job.triggeredBy?.name ?? "sistem"} />
            <KV label="Mulai" value={job.startedAt ? formatDate(job.startedAt) : "—"} />
            <KV label="Selesai" value={job.finishedAt ? formatDate(job.finishedAt) : "—"} />
          </View>
        </View>

        {job.error ? (
          <View style={[s.callout, { borderLeftColor: C.danger }]}>
            <Text style={[s.calloutTitle, { color: C.danger }]}>Pemindaian gagal</Text>
            <Text style={s.para}>{job.error}</Text>
          </View>
        ) : null}

        <View style={s.section}>
          <Text style={s.sectionTitle}>Temuan ({job.vulnerabilities.length})</Text>
          {job.vulnerabilities.length === 0 ? (
            <Text style={s.emptyText}>Tidak ada temuan baru pada pemindaian ini.</Text>
          ) : (
            job.vulnerabilities.map((v) => (
              <View key={v.code} style={s.finding}>
                <View style={s.findingHead}>
                  <Text style={s.findingTitle}>{v.title}</Text>
                  {severityBadge(v.severity)}
                </View>
                <Text style={s.code}>
                  {v.code} · {v.category} · {VULN_STATUS_META[v.status]?.label ?? v.status}
                  {v.cwe ? ` · ${v.cwe}` : ""}
                </Text>
                {v.surface ? (
                  <Text style={{ fontSize: 7, color: C.muted, marginBottom: 3 }}>Surface: {v.surface}</Text>
                ) : null}
                <Text style={s.para}>{v.description || "Tidak ada deskripsi."}</Text>
                {v.evidence ? (
                  <View style={{ backgroundColor: "#0f172a", borderRadius: 4, padding: 6, marginTop: 4 }}>
                    <Text style={{ fontFamily: "Courier", fontSize: 6.5, color: "#e2e8f0", lineHeight: 1.4 }}>
                      {v.evidence.length > 900 ? `${v.evidence.slice(0, 900)} …` : v.evidence}
                    </Text>
                  </View>
                ) : null}
                {v.remediation ? (
                  <Text style={[s.para, { marginTop: 4, color: C.ok }]}>Rekomendasi: {v.remediation}</Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        <View style={[s.callout, { borderLeftColor: C.warn }]}>
          <Text style={[s.calloutTitle, { color: C.warn }]}>Catatan Metodologi</Text>
          <Text style={s.para}>
            Pemindaian ini menggabungkan cek pasif deterministik bawaan LINMAS
            {job.engine.includes("claude-bughunter") ? " dengan pemetaan permukaan serangan Claude-BugHunter" : ""}. Temuan
            ber-severity Informasi
            {candidates > 0 ? ` (${candidates} baris)` : ""} merupakan kandidat yang belum dikonfirmasi dan harus diverifikasi
            manual oleh auditor sebelum dinaikkan statusnya. Hasil hanya boleh digunakan untuk perbaikan keamanan aplikasi.
          </Text>
        </View>

        <Footer label={`Laporan pemindaian ${job.code}`} />
      </Page>
    </Document>
  );
}

/* ----------------------- Rekapitulasi pemindaian eksternal ----------------- */

export type PdfExternalScanRow = {
  code: string;
  title: string;
  tool: string;
  scanDate: Date | null;
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
  riskScore: number | null;
  fileName: string;
  fileSize: number;
  createdAt: Date;
  application: { name: string; opd: { name: string } };
};

export function ExternalScansReportDoc({
  items,
  filters,
  summary,
}: {
  items: PdfExternalScanRow[];
  filters: { label: string; value: string }[];
  summary: { total: number; findings: number; critical: number; high: number };
}) {
  return (
    <Document
      title="Rekapitulasi Pemindaian Eksternal"
      author="Diskominfo Kabupaten Ciamis"
      creator="LINMAS Ciamis"
    >
      <Page size="A4" orientation="landscape" style={s.page}>
        <Header
          title="Rekapitulasi Pemindaian Pihak Ketiga"
          subtitle={filters.map((f) => `${f.label}: ${f.value}`).join("  ·  ") || "Seluruh hasil pemindaian eksternal"}
          meta={[`Dicetak: ${formatDate(new Date())}`, "LINMAS Ciamis"]}
        />
        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          {[
            { label: "Total berkas", value: summary.total, color: C.ink },
            { label: "Total temuan", value: summary.findings, color: C.brand },
            { label: "Kritis", value: summary.critical, color: C.danger },
            { label: "Tinggi", value: summary.high, color: C.warn },
          ].map((st, i, arr) => (
            <View key={st.label} style={i === arr.length - 1 ? s.statBoxLast : s.statBox}>
              <Text style={[s.statValue, { color: st.color }]}>{st.value}</Text>
              <Text style={s.statLabel}>{st.label}</Text>
            </View>
          ))}
        </View>

        <View style={s.table}>
          <View style={s.thead} fixed>
            <Text style={[s.th, { width: 60 }]}>Kode</Text>
            <Text style={[s.th, { flex: 1 }]}>Laporan</Text>
            <Text style={[s.th, { width: 70 }]}>Alat</Text>
            <Text style={[s.th, { width: 110 }]}>Aplikasi</Text>
            <Text style={[s.th, { width: 96 }]}>OPD</Text>
            <Text style={[s.th, { width: 50 }]}>Tanggal</Text>
            <Text style={[s.th, { width: 30 }]}>K</Text>
            <Text style={[s.th, { width: 30 }]}>T</Text>
            <Text style={[s.th, { width: 30 }]}>S</Text>
            <Text style={[s.th, { width: 32 }]}>Total</Text>
            <Text style={[s.th, { width: 58 }]}>Berkas</Text>
          </View>
          {items.length === 0 ? (
            <View style={s.trLast}>
              <Text style={[s.td, { width: "100%" }]}>Tidak ada hasil pemindaian eksternal pada filter ini.</Text>
            </View>
          ) : (
            items.map((e, i) => (
              <View key={e.code} style={i === items.length - 1 ? s.trLast : s.tr} wrap={false}>
                <Text style={[s.td, { width: 60, fontFamily: "Courier", fontSize: 6.5 }]}>{e.code}</Text>
                <Text style={[s.tdStrong, { flex: 1 }]}>{e.title}</Text>
                <Text style={[s.td, { width: 70 }]}>{EXTERNAL_SCAN_TOOL_META[e.tool]?.label ?? e.tool}</Text>
                <Text style={[s.td, { width: 110 }]}>{e.application.name}</Text>
                <Text style={[s.td, { width: 96 }]}>{e.application.opd.name}</Text>
                <Text style={[s.td, { width: 50 }]}>{formatDate(e.scanDate, "dd/MM/yy")}</Text>
                <Text style={[s.td, { width: 30, color: e.criticalCount ? C.danger : undefined }]}>{e.criticalCount}</Text>
                <Text style={[s.td, { width: 30, color: e.highCount ? C.warn : undefined }]}>{e.highCount}</Text>
                <Text style={[s.td, { width: 30 }]}>{e.mediumCount}</Text>
                <Text style={[s.td, { width: 32 }]}>{e.findingsCount}</Text>
                <Text style={[s.td, { width: 58, fontSize: 6.5 }]}>{fileSizeKb(e.fileSize)}</Text>
              </View>
            ))
          )}
        </View>

        <Text style={{ fontSize: 7, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>
          Rekapitulasi ini merangkum hasil pemindaian yang diunggah dari alat pihak ketiga (Acunetix, Nessus, Burp, ZAP,
          dan sejenisnya). Berkas asli dapat diunduh dari LINMAS dan, untuk berkas PDF, digabungkan ke laporan PDF aplikasi
          terkait.
        </Text>

        <Footer label="Rekapitulasi pemindaian eksternal" />
      </Page>
    </Document>
  );
}