import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { OPEN_VULN_STATUSES } from "@/lib/constants";
import { AppShell } from "@/components/app-shell";
import { Flash } from "@/components/flash";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const opdFilter = user.role === "OPD" && user.opdId ? { opdId: user.opdId } : {};

  const [openVulns, pendingSubmissions, unread, notifications] = await Promise.all([
    prisma.vulnerability.count({
      where: { status: { in: [...OPEN_VULN_STATUSES] }, application: opdFilter },
    }),
    prisma.application.count({
      where: { status: { in: ["SUBMITTED", "REVIEW"] }, ...opdFilter },
    }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarColor: user.avatarColor,
        jobTitle: user.jobTitle,
        opdName: user.opd?.name ?? null,
      }}
      counts={{ openVulns, pendingSubmissions, unreadNotifications: unread }}
      notifications={notifications.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        link: n.link,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      }))}
    >
      {children}
      <Suspense fallback={null}>
        <Flash />
      </Suspense>
    </AppShell>
  );
}