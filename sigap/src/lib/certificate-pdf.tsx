import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import type { Prisma } from "@prisma/client";
import { APP_TYPE_META } from "@/lib/constants";
import { getCertificateLogoDataUrl } from "@/lib/brand-assets";
import { getTteConfig } from "@/lib/tte";
import { CertificateDoc } from "@/lib/pdf/certificate";

export type CertificateWithContext = Prisma.CertificateGetPayload<{
  include: { application: { include: { opd: true } }; issuedBy: true };
}>;

const FALLBACK_SIGNER = {
  providerName: "Penyelenggara Sertifikat Elektronik",
  signerName: "",
  signerPosition: "Kepala Dinas Komunikasi dan Informatika",
  signerInstitution: "Dinas Komunikasi dan Informatika Kabupaten Ciamis",
};

function imageDataUrl(bytes: Uint8Array | null, mime: string | null): string | null {
  if (!bytes || bytes.byteLength === 0) return null;
  return `data:${mime || "image/png"};base64,${Buffer.from(bytes).toString("base64")}`;
}

export function certificateBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Menyusun dokumen sertifikat (A4) untuk satu sertifikat. Dipakai bersama oleh
 * endpoint unduhan dan proses TTE supaya byte yang ditandatangani persis sama
 * dengan yang ditampilkan.
 */
export async function buildCertificatePdf(
  cert: CertificateWithContext,
  options: { baseUrl?: string } = {},
): Promise<{ buffer: Uint8Array<ArrayBuffer>; filename: string; verifyUrl: string }> {
  const baseUrl = (options.baseUrl || certificateBaseUrl()).replace(/\/+$/, "");
  const verifyUrl = `${baseUrl}/verify/${cert.code}`;
  const [logoDataUrl, config] = await Promise.all([getCertificateLogoDataUrl(), getTteConfig()]);

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 0,
    width: 512,
    errorCorrectionLevel: "M",
    color: { dark: "#0b1020", light: "#ffffff" },
  });

  const description =
    cert.application.description?.trim() ||
    `Sistem Elektronik milik ${cert.application.opd.name} yang terdaftar dan dinilai keamanannya melalui LINMAS Kabupaten Ciamis.`;

  const buffer = await renderToBuffer(
    <CertificateDoc
      code={cert.code}
      applicationName={cert.application.name}
      opdName={cert.application.opd.name}
      typeLabel={APP_TYPE_META[cert.application.type]?.label ?? cert.application.type}
      description={description}
      issuedAt={cert.issuedAt}
      expiresAt={cert.expiresAt}
      issuerName={cert.issuedBy?.name ?? FALLBACK_SIGNER.signerPosition}
      logoDataUrl={logoDataUrl}
      qrDataUrl={qrDataUrl}
      verifyUrl={verifyUrl}
      providerName={config?.providerName?.trim() || FALLBACK_SIGNER.providerName}
      signer={{
        name: config?.signerName?.trim() || FALLBACK_SIGNER.signerName,
        position: config?.signerPosition?.trim() || FALLBACK_SIGNER.signerPosition,
        institution: config?.signerInstitution?.trim() || FALLBACK_SIGNER.signerInstitution,
        imageDataUrl: imageDataUrl(config?.signerImage ?? null, config?.signerImageMime ?? null),
      }}
      tte={{
        signedAt: cert.tteSignedAt,
        certificateId: cert.tteCertificateId,
        documentHash: cert.tteDocumentHash,
        signerName: cert.tteSignerName,
      }}
    />,
  );

  return { buffer: new Uint8Array(buffer), filename: `sertifikat-${cert.code}.pdf`, verifyUrl };
}