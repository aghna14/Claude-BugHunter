import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { LoginExperience } from "@/components/login-experience";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  // Server-side check (verifies the session against the DB, including
  // revocation) so an already signed-in user never sees the login form.
  if (await getSessionUser()) redirect("/");

  const [apps, vulns, certs] = await Promise.all([
    prisma.application.count(),
    prisma.vulnerability.count(),
    prisma.certificate.count({ where: { status: "ACTIVE" } }),
  ]);

  return <LoginExperience stats={{ apps, vulns, certs }} />;
}