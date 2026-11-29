import Link from "next/link";
import {
  Award,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Info,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { cn, fromNow } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { markAllNotificationsRead, markNotificationRead } from "@/app/actions/notifications";
import { redirect } from "next/navigation";

const TYPE_META: Record<string, { icon: React.ComponentType<{ className?: string }>; tone: string; bg: string; label: string }> = {
  critical: { icon: ShieldAlert, tone: "text-rose-500", bg: "bg-rose-500/10", label: "Kritis" },
  warning: { icon: TriangleAlert, tone: "text-amber-500", bg: "bg-amber-500/10", label: "Peringatan" },
  success: { icon: CheckCircle2, tone: "text-emerald-500", bg: "bg-emerald-500/10", label: "Berhasil" },
  info: { icon: Info, tone: "text-sky-500", bg: "bg-sky-500/10", label: "Informasi" },
};

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const filter = typeof sp.filter === "string" ? sp.filter : "all";
  const type = typeof sp.type === "string" ? sp.type : "";

  const where = {
    userId: user.id,
    ...(filter === "unread" ? { isRead: false } : {}),
    ...(type ? { type } : {}),
  };

  const [items, unreadCount, totalCount, typeGroups] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    prisma.notification.count({ where: { userId: user.id } }),
    prisma.notification.groupBy({ by: ["type"], where: { userId: user.id }, _count: true }),
  ]);

  const countType = (t: string) => typeGroups.find((g) => g.type === t)?._count ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifikasi"
        description="Pemberitahuan temuan keamanan, status pengajuan, dan penerbitan sertifikat."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Notifikasi" }]}
        actions={
          unreadCount > 0 ? (
            <form action={markAllNotificationsRead}>
              <button className="btn-outline">
                <CheckCheck className="h-4 w-4" /> Tandai semua dibaca
              </button>
            </form>
          ) : (
            <span className="badge bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400">
              <Sparkles className="h-3 w-3" /> Semua terbaca
            </span>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="card col-span-2 flex items-center gap-3 p-4 sm:col-span-1">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500/10">
            <Bell className="h-4 w-4 text-indigo-500" />
          </span>
          <div>
            <p className="text-xl font-bold leading-none">{totalCount}</p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">Total</p>
          </div>
        </div>
        {[
          { key: "critical", label: "Kritis", icon: ShieldAlert, tone: "text-rose-500", bg: "bg-rose-500/10" },
          { key: "warning", label: "Peringatan", icon: TriangleAlert, tone: "text-amber-500", bg: "bg-amber-500/10" },
          { key: "success", label: "Berhasil", icon: CheckCircle2, tone: "text-emerald-500", bg: "bg-emerald-500/10" },
          { key: "info", label: "Informasi", icon: Info, tone: "text-sky-500", bg: "bg-sky-500/10" },
        ].map((t) => (
          <Link
            key={t.key}
            href={`/notifications?type=${t.key}${filter === "unread" ? "&filter=unread" : ""}`}
            className={cn(
              "card flex items-center gap-3 p-4 transition-colors",
              type === t.key ? "border-accent/40 ring-1 ring-accent/15" : "hover:border-accent/25",
            )}
          >
            <span className={cn("grid h-9 w-9 place-items-center rounded-lg", t.bg)}>
              <t.icon className={cn("h-4 w-4", t.tone)} />
            </span>
            <div>
              <p className="text-xl font-bold leading-none">{countType(t.key)}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">{t.label}</p>
            </div>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-card p-1">
        {[
          { key: "all", label: "Semua", count: totalCount },
          { key: "unread", label: "Belum dibaca", count: unreadCount },
        ].map((f) => (
          <Link
            key={f.key}
            href={`/notifications?filter=${f.key}${type ? `&type=${type}` : ""}`}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
              filter === f.key ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            {f.label}
            <span className={cn("rounded-full px-1.5 text-[9px] font-bold", filter === f.key ? "bg-accent/15" : "bg-surface-2")}>
              {f.count}
            </span>
          </Link>
        ))}
        {(type || filter !== "all") && (
          <Link href="/notifications" className="ml-auto px-3 text-[11px] font-medium text-muted hover:text-fg">
            Reset filter
          </Link>
        )}
      </div>

      <div className="card overflow-hidden">
        {items.length === 0 ? (
          <EmptyState
            icon={filter === "unread" ? BellOff : Bell}
            title={filter === "unread" ? "Tidak ada notifikasi baru" : "Belum ada notifikasi"}
            description={
              filter === "unread"
                ? "Semua notifikasi telah Anda baca. Pemberitahuan baru akan muncul di sini."
                : "Notifikasi tentang temuan, pengajuan, dan sertifikat akan tampil di sini."
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((n) => {
              const meta = TYPE_META[n.type] ?? TYPE_META.info;
              const Icon = meta.icon;
              return (
                <li key={n.id} className={cn("group flex items-start gap-3.5 px-4 py-4 transition-colors hover:bg-surface-2/40", !n.isRead && "bg-indigo-500/[0.035]")}>
                  <span className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg", meta.bg)}>
                    <Icon className={cn("h-4 w-4", meta.tone)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={cn("text-[13px] leading-snug", n.isRead ? "font-medium text-fg/85" : "font-semibold text-fg")}>
                        {n.title}
                      </p>
                      {!n.isRead && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />}
                    </div>
                    {n.message && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{n.message}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                      <span className={cn("font-semibold", meta.tone)}>{meta.label}</span>
                      <span className="text-muted/40">·</span>
                      <span>{fromNow(n.createdAt)}</span>
                      {n.link && (
                        <>
                          <span className="text-muted/40">·</span>
                          <Link href={n.link} className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">
                            Buka <ChevronRight className="h-2.5 w-2.5" />
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!n.isRead && (
                      <form action={markNotificationRead.bind(null, n.id)}>
                        <button className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-emerald-500" title="Tandai dibaca">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-[11px] text-muted">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Notifikasi hanya dapat dilihat oleh akun Anda.
        </span>
        <span className="flex items-center gap-2">
          <Award className="h-3.5 w-3.5" /> {unreadCount} belum dibaca
        </span>
      </div>
    </div>
  );
}