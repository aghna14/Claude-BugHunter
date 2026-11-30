import React from "react";
import { Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import { formatDate } from "@/lib/utils";

const C = {
  ink: "#0f172a",
  body: "#1f2937",
  muted: "#6b7280",
  line: "#d7dee8",
  brand: "#0a5099",
  brandSoft: "#eef4fb",
  ok: "#047857",
  okSoft: "#ecfdf5",
  warn: "#b45309",
  warnSoft: "#fffbeb",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 38,
    paddingBottom: 34,
    paddingHorizontal: 46,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: C.body,
    backgroundColor: "#ffffff",
  },

  header: { alignItems: "center" },
  logo: { width: 58, height: 76, objectFit: "contain" },
  org: { fontSize: 14, fontFamily: "Helvetica-Bold", color: C.ink, letterSpacing: 0.4, marginTop: 8 },
  orgSub: { fontSize: 12.5, fontFamily: "Helvetica-Bold", color: C.ink, letterSpacing: 0.4, marginTop: 2 },
  rule: { height: 2, backgroundColor: C.brand, marginTop: 10 },

  titleWrap: { alignItems: "center", marginTop: 18 },
  title: { fontSize: 17, fontFamily: "Helvetica-Bold", color: C.ink, letterSpacing: 1.2 },
  subtitle: { fontSize: 11, fontFamily: "Helvetica-Bold", color: C.ink, letterSpacing: 0.8, marginTop: 5, textAlign: "center" },
  number: { fontSize: 10.5, fontFamily: "Helvetica-Bold", color: C.brand, marginTop: 9, letterSpacing: 0.6 },

  fields: { marginTop: 20 },
  row: { flexDirection: "row", marginBottom: 7 },
  label: { width: 158, fontSize: 9, color: C.body },
  colon: { width: 12, fontSize: 9, color: C.body },
  value: { flex: 1, fontSize: 9, color: C.ink },
  valueStrong: { flex: 1, fontSize: 9, fontFamily: "Helvetica-Bold", color: C.ink },

  sectionTitle: { fontSize: 9.5, fontFamily: "Helvetica-Bold", color: C.ink, marginTop: 14, marginBottom: 5 },
  sectionLead: { fontSize: 8.8, color: C.body, marginBottom: 4 },
  listItem: { flexDirection: "row", marginBottom: 3.5, paddingRight: 6 },
  listNum: { width: 14, fontSize: 8.8, color: C.body },
  listText: { flex: 1, fontSize: 8.8, color: C.body, lineHeight: 1.45 },

  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginTop: 18 },
  qrWrap: { width: 150, alignItems: "flex-start" },
  qr: { width: 104, height: 104 },
  qrCaption: { fontSize: 6.8, color: C.muted, marginTop: 4, textAlign: "left" },
  qrCode: { fontSize: 7.2, fontFamily: "Helvetica-Bold", color: C.ink, marginTop: 2 },

  signWrap: { width: 250, alignItems: "center" },
  signPlace: { fontSize: 9, fontFamily: "Helvetica-Bold", color: C.ink, textAlign: "center" },
  signOrg: { fontSize: 9, fontFamily: "Helvetica-Bold", color: C.ink, textAlign: "center", marginTop: 1 },
  signImage: { width: 120, height: 48, marginTop: 6, objectFit: "contain" },
  signSpace: { height: 48, marginTop: 6 },
  signName: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: C.ink,
    textAlign: "center",
    marginTop: 2,
    textDecoration: "underline",
  },
  signRole: { fontSize: 7.6, color: C.muted, textAlign: "center", marginTop: 2 },

  tteBox: {
    marginTop: 8,
    borderWidth: 0.8,
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 6,
    width: "100%",
  },
  tteHead: { fontSize: 6.6, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  tteLine: { fontSize: 6.2, marginTop: 1.5 },

  note: { marginTop: 16, borderTopWidth: 0.8, borderTopColor: C.line, paddingTop: 7 },
  noteTitle: { fontSize: 7.8, fontFamily: "Helvetica-Bold", color: C.ink, marginBottom: 3 },
  noteText: { fontSize: 7.2, color: C.body, lineHeight: 1.45 },
  noteMeta: { fontSize: 6.8, color: C.muted, marginTop: 4, lineHeight: 1.4 },
});

export type CertificatePdfProps = {
  code: string;
  applicationName: string;
  opdName: string;
  typeLabel: string;
  description: string;
  issuedAt: Date;
  expiresAt: Date;
  issuerName: string;
  logoDataUrl: string;
  qrDataUrl: string;
  verifyUrl: string;
  providerName: string;
  signer: {
    name: string;
    position: string;
    institution: string;
    imageDataUrl: string | null;
  };
  tte: {
    signedAt: Date | null;
    certificateId: string | null;
    documentHash: string | null;
    signerName: string | null;
  };
};

const OBLIGATIONS = [
  "Memastikan keamanan informasi Sistem Elektronik sesuai dengan ketentuan peraturan perundang-undangan.",
  "Menyediakan sistem pengamanan yang mencakup prosedur dan penanggulangan terhadap ancaman dan serangan yang menimbulkan gangguan, kegagalan, dan kerugian.",
  "Melakukan pelindungan Data Pribadi sesuai dengan ketentuan peraturan perundang-undangan.",
  "Melakukan uji kelaikan Sistem Elektronik secara berkala dan menindaklanjuti temuan keamanan yang dilaporkan.",
  "Menerapkan arsitektur Sistem Pemerintahan Berbasis Elektronik (SPBE) serta melaporkan perubahan material pada Sistem Elektronik kepada Diskominfo.",
];

function clamp(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function CertificateDoc(props: CertificatePdfProps) {
  const signed = Boolean(props.tte.signedAt);
  return (
    <Document title={`Sertifikat Keamanan ${props.code}`} author={props.signer.institution} subject={`Sertifikat ${props.applicationName}`}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={props.logoDataUrl} style={s.logo} />
          <Text style={s.org}>PEMERINTAH KABUPATEN CIAMIS</Text>
          <Text style={s.orgSub}>DINAS KOMUNIKASI DAN INFORMATIKA</Text>
          <View style={s.rule} />
        </View>

        <View style={s.titleWrap}>
          <Text style={s.title}>SERTIFIKAT KEAMANAN</Text>
          <Text style={s.subtitle}>SISTEM ELEKTRONIK LINGKUP PEMERINTAH DAERAH</Text>
          <Text style={s.number}>No. : {props.code}</Text>
        </View>

        <View style={s.fields}>
          <View style={s.row}>
            <Text style={s.label}>PEJABAT PENERBIT</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.valueStrong}>{props.issuerName}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>NAMA SISTEM ELEKTRONIK</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.valueStrong}>{props.applicationName}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>INSTANSI/INSTITUSI</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.value}>{props.opdName}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>JENIS SISTEM ELEKTRONIK</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.value}>{props.typeLabel}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>FUNGSI SISTEM ELEKTRONIK</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.value}>{clamp(props.description, 520)}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>TANGGAL TERBIT</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.value}>{formatDate(props.issuedAt, "d MMMM yyyy")}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.label}>BERLAKU HINGGA</Text>
            <Text style={s.colon}>:</Text>
            <Text style={s.value}>{formatDate(props.expiresAt, "d MMMM yyyy")}</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>Keterangan</Text>
        <Text style={s.sectionLead}>Pemegang sertifikat wajib melakukan:</Text>
        {OBLIGATIONS.map((item, index) => (
          <View key={item} style={s.listItem}>
            <Text style={s.listNum}>{index + 1}.</Text>
            <Text style={s.listText}>{item}</Text>
          </View>
        ))}

        <View style={s.footerRow}>
          <View style={s.qrWrap}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={props.qrDataUrl} style={s.qr} />
            <Text style={s.qrCaption}>Pindai QR untuk memeriksa keaslian sertifikat.</Text>
            <Text style={s.qrCode}>{props.code}</Text>
          </View>

          <View style={s.signWrap}>
            <Text style={s.signPlace}>Ciamis, {formatDate(props.issuedAt, "d MMMM yyyy")}</Text>
            <Text style={s.signOrg}>{props.signer.position.toUpperCase()}</Text>
            {props.signer.imageDataUrl ? (
              // eslint-disable-next-line jsx-a11y/alt-text
              <Image src={props.signer.imageDataUrl} style={s.signImage} />
            ) : (
              <View style={s.signSpace} />
            )}
            <Text style={s.signName}>{props.signer.name || "……………………………………"}</Text>
            <Text style={s.signRole}>{props.signer.institution}</Text>

            <View
              style={[
                s.tteBox,
                signed
                  ? { borderColor: C.ok, backgroundColor: C.okSoft }
                  : { borderColor: C.warn, borderStyle: "dashed", backgroundColor: C.warnSoft },
              ]}
            >
              <Text style={[s.tteHead, { color: signed ? C.ok : C.warn }]}>
                {signed ? "DOKUMEN DITANDATANGANI SECARA ELEKTRONIK" : "BELUM DITANDATANGANI SECARA ELEKTRONIK"}
              </Text>
              {signed ? (
                <>
                  <Text style={[s.tteLine, { color: C.body }]}>Penyelenggara: {props.providerName}</Text>
                  {props.tte.signerName && <Text style={[s.tteLine, { color: C.body }]}>Penanda tangan: {props.tte.signerName}</Text>}
                  <Text style={[s.tteLine, { color: C.body }]}>
                    Waktu: {formatDate(props.tte.signedAt, "d MMM yyyy HH:mm")} WIB
                  </Text>
                  {props.tte.certificateId && (
                    <Text style={[s.tteLine, { color: C.muted }]}>ID sertifikat: {props.tte.certificateId}</Text>
                  )}
                  {props.tte.documentHash && (
                    <Text style={[s.tteLine, { color: C.muted }]} wrap>
                      SHA-256: {props.tte.documentHash.slice(0, 40)}…
                    </Text>
                  )}
                </>
              ) : (
                <Text style={[s.tteLine, { color: C.body }]}>
                  Dokumen ini sah sebagai sertifikat, namun belum memiliki tanda tangan elektronik tersertifikasi.
                </Text>
              )}
            </View>
          </View>
        </View>

        <View style={s.note}>
          <Text style={s.noteTitle}>Catatan</Text>
          <Text style={s.noteText}>
            {signed
              ? `Dokumen ini ditandatangani secara elektronik menggunakan sertifikat elektronik yang diterbitkan oleh ${props.providerName}. Keaslian tanda tangan dan isi dokumen dapat diverifikasi melalui ${props.verifyUrl}.`
              : `Dokumen ini diterbitkan oleh Dinas Komunikasi dan Informatika Kabupaten Ciamis. Versi bertanda tangan elektronik tersedia setelah proses TTE selesai. Verifikasi keaslian sertifikat melalui ${props.verifyUrl}.`}
          </Text>
          <Text style={s.noteMeta}>
            {props.code} · diterbitkan {formatDate(props.issuedAt, "d MMMM yyyy")} · berlaku hingga{" "}
            {formatDate(props.expiresAt, "d MMMM yyyy")} · LINMAS Ciamis
          </Text>
        </View>
      </Page>
    </Document>
  );
}