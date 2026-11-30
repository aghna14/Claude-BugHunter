import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { RegisterExperience } from "@/components/register-experience";

export const metadata: Metadata = { title: "Pendaftaran Operator OPD" };

export default async function RegisterPage() {
  // Already signed in? No reason to show a registration form.
  if (await getSessionUser()) redirect("/");

  const opds = await prisma.opd.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return <RegisterExperience opds={opds} />;
}
