import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ results: [] });

  const opdScope = user.role === "OPD" && user.opdId ? user.opdId : undefined;

  const [applications, vulnerabilities, certificates, opds] = await Promise.all([
    prisma.application.findMany({
      where: {
        AND: [
          opdScope ? { opdId: opdScope } : {},
          { OR: [{ name: { contains: q } }, { opd: { name: { contains: q } } }, { techStack: { contains: q } }] },
        ],
      },
      include: { opd: true },
      take: 5,
    }),
    prisma.vulnerability.findMany({
      where: {
        AND: [
          opdScope ? { application: { opdId: opdScope } } : {},
          { OR: [{ title: { contains: q } }, { code: { contains: q } }, { category: { contains: q } }] },
        ],
      },
      include: { application: { include: { opd: true } } },
      take: 5,
    }),
    user.role === "OPD"
      ? Promise.resolve([])
      : prisma.certificate.findMany({
          where: { OR: [{ code: { contains: q } }, { application: { name: { contains: q } } }] },
          include: { application: { include: { opd: true } } },
          take: 4,
        }),
    user.role === "OPD"
      ? Promise.resolve([])
      : prisma.opd.findMany({ where: { name: { contains: q } }, take: 4 }),
  ]);

  const results = [
    ...applications.map((a) => ({
      type: "Aplikasi",
      id: a.id,
      title: a.name,
      subtitle: `${a.opd.name} · ${a.status}`,
      href: `/applications/${a.id}`,
    })),
    ...vulnerabilities.map((v) => ({
      type: "Kerentanan",
      id: v.id,
      title: v.title,
      subtitle: `${v.code} · ${v.severity} · ${v.application.name}`,
      href: `/vulnerabilities/${v.id}`,
    })),
    ...certificates.map((c) => ({
      type: "Sertifikat",
      id: c.id,
      title: c.code,
      subtitle: `${c.application.name} · ${c.status}`,
      href: `/certificates/${c.id}`,
    })),
    ...opds.map((o) => ({
      type: "OPD",
      id: o.id,
      title: o.name,
      subtitle: `Kode ${o.code}`,
      href: `/applications?opd=${o.id}`,
    })),
  ];

  return NextResponse.json({ results: results.slice(0, 12) });
}