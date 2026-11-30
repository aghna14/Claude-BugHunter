import React from "react";
import { NextResponse } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export type PdfAttachment = { name: string; data: Uint8Array; mimeType?: string };

/** Upper bound on the bytes we are willing to merge into one generated report. */
const MAX_ATTACHMENT_BYTES = 40 * 1024 * 1024;

function isPdfAttachment(att: PdfAttachment) {
  if ((att.mimeType ?? "").toLowerCase().includes("pdf")) return true;
  return att.data[0] === 0x25 && att.data[1] === 0x50 && att.data[2] === 0x44 && att.data[3] === 0x46;
}

/**
 * Appends the pages of uploaded PDF reports to the generated document. A
 * corrupt or encrypted attachment is skipped rather than failing the whole
 * report — the metadata table still lists every upload.
 */
async function appendPdfAttachments(base: Uint8Array, attachments: PdfAttachment[]): Promise<Uint8Array> {
  const mergeable = attachments.filter(isPdfAttachment);
  if (mergeable.length === 0) return base;
  const totalBytes = mergeable.reduce((sum, a) => sum + a.data.byteLength, 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) return base;

  try {
    const merged = await PDFDocument.load(base);
    let added = 0;
    for (const att of mergeable.slice(0, 25)) {
      try {
        const source = await PDFDocument.load(att.data, { ignoreEncryption: true });
        const pages = await merged.copyPages(source, source.getPageIndices());
        for (const page of pages) merged.addPage(page);
        added += 1;
      } catch {
        // Skip an individual attachment that cannot be parsed.
      }
    }
    if (added === 0) return base;
    return await merged.save();
  } catch {
    return base;
  }
}

export async function renderPdfResponse(
  element: React.ReactElement<DocumentProps>,
  filename: string,
  attachments: PdfAttachment[] = [],
) {
  const rendered = await renderToBuffer(element);
  const buffer = attachments.length ? await appendPdfAttachments(rendered, attachments) : rendered;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function logReport(input: {
  code: string;
  title: string;
  type: string;
  filters?: string;
}) {
  try {
    const user = await getSessionUser();
    await prisma.report.create({
      data: {
        code: input.code,
        title: input.title,
        type: input.type,
        filters: input.filters ?? null,
        createdById: user?.id ?? null,
      },
    });
  } catch {
    // Logging a report must never block PDF generation.
  }
}

export function reportCode(prefix: string) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `${prefix}-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function pdfFilename(base: string) {
  return `${base.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/-+/g, "-").toLowerCase()}.pdf`;
}