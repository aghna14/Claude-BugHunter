import React from "react";
import { NextResponse } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function renderPdfResponse(element: React.ReactElement<DocumentProps>, filename: string) {
  const buffer = await renderToBuffer(element);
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