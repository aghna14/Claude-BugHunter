import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "Beranda",
  description:
    "LINMAS Ciamis — portal asesmen keamanan, manajemen kerentanan, sertifikasi, dan verifikasi publik aplikasi perangkat daerah Kabupaten Ciamis.",
};

// Counts come from the database on each request; keep the page dynamic so the
// public landing always reflects the current state of the portal.
export const dynamic = "force-dynamic";

async function safeCount(task: () => Promise<number>, fallback = 0): Promise<number> {
  try {
    return await task();
  } catch {
    return fallback;
  }
}

export default async function LandingRoute() {
  const [apps, opds, certs, fixed, opdOptions] = await Promise.all([
    safeCount(() => prisma.application.count()),
    safeCount(() => prisma.opd.count()),
    safeCount(() => prisma.certificate.count({ where: { status: "ACTIVE" } })),
    safeCount(() =>
      prisma.vulnerability.count({
        where: { status: { in: ["REMEDIATED", "VERIFIED", "CLOSED"] } },
      }),
    ),
    prisma.opd
      .findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, code: true },
      })
      .catch(() => []),
  ]);

  return <LandingPage stats={{ apps, opds, certs, fixed }} opdOptions={opdOptions} />;
}