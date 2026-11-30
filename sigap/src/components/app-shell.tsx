"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Award,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  Command,
  FileSignature,
  FileText,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Radar,
  ScanSearch,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { cn, fromNow, initials } from "@/lib/utils";
import { NAV_SECTIONS, ROLE_META } from "@/lib/constants";
import { logoutAction } from "@/app/actions/auth";
import { markAllNotificationsRead } from "@/app/actions/notifications";
import { LogoMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette } from "@/components/command-palette";

export type ShellUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarColor: string;
  jobTitle: string | null;
  opdName: string | null;
};

export type ShellNotification = {
  id: string;
  title: string;
  message: string | null;
  type: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  "shield-alert": ShieldAlert,
  boxes: Boxes,
  inbox: Inbox,
  scan: ScanSearch,
  radar: Radar,
  upload: Upload,
  award: Award,
  building: Building2,
  "file-text": FileText,
  users: Users,
  settings: Settings,
  sliders: SlidersHorizontal,
  signature: FileSignature,
};

const notifTone: Record<string, string> = {
  critical: "bg-rose-500",
  warning: "bg-amber-500",
  success: "bg-emerald-500",
  info: "bg-indigo-500",
};

export function AppShell({
  user,
  notifications,
  counts,
  children,
}: {
  user: ShellUser;
  notifications: ShellNotification[];
  counts: { openVulns: number; pendingSubmissions: number; unreadNotifications: number };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setUserOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const roleMeta = ROLE_META[user.role] ?? ROLE_META.OPD;
  const navSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (user.role === "OPD" && (item.href === "/users" || item.href === "/opds")) return false;
      if (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN" && item.href === "/users") return false;
      if (item.href === "/settings/scanner" && user.role !== "SUPER_ADMIN") return false;
      if (item.href === "/settings/tte" && user.role !== "SUPER_ADMIN") return false;
      return true;
    }),
  }));

  const badgeFor = (href: string) => {
    if (href === "/vulnerabilities") return counts.openVulns;
    if (href === "/submissions") return counts.pendingSubmissions;
    return 0;
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark className="h-9 w-9" />
          <div className="leading-tight">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[16px] font-bold tracking-tight text-white">LINMAS</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-indigo-200">
                Ciamis
              </span>
            </div>
            <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-white/35">Keamanan Aplikasi</p>
          </div>
        </Link>
        <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white lg:hidden">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 py-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500/30 to-violet-500/20 ring-1 ring-inset ring-white/10">
            <Building2 className="h-4 w-4 text-indigo-200" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-white/85">Pemerintah Kab. Ciamis</p>
            <p className="truncate text-[10px] text-white/40">Diskominfo</p>
          </div>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-white/30" />
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {navSections.map((section) => (
          <div key={section.label}>
            <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/30">{section.label}</p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = iconMap[item.icon] ?? Activity;
                const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                const badge = badgeFor(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-all",
                      active ? "bg-white/[0.07] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white/90",
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-indigo-400 to-fuchsia-400" />
                    )}
                    <Icon className={cn("h-[17px] w-[17px] shrink-0 transition-colors", active ? "text-indigo-300" : "text-white/40 group-hover:text-white/70")} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge > 0 && (
                      <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">{badge}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-white/[0.06] p-3">
        <a
          href="mailto:diskominfo@ciamiskab.go.id"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12px] font-medium text-white/50 transition-colors hover:bg-white/[0.04] hover:text-white/90"
        >
          <LifeBuoy className="h-4 w-4" />
          Pusat bantuan
        </a>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
          <div className="flex items-center gap-2 text-[11px] font-medium text-white/75">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Semua sistem normal
          </div>
          <p className="mt-1 text-[9px] uppercase tracking-wider text-white/30">Monitoring aktif · LINMAS v1.0</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] border-r border-white/[0.05] bg-sidebar lg:block">{sidebar}</aside>

      {/* Mobile sidebar */}
      <div className={cn("fixed inset-0 z-[90] lg:hidden", mobileOpen ? "pointer-events-auto" : "pointer-events-none")}>
        <div
          className={cn("absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity", mobileOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={cn(
            "absolute inset-y-0 left-0 w-[280px] border-r border-white/[0.05] bg-sidebar shadow-2xl transition-transform duration-300",
            mobileOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          {sidebar}
        </aside>
      </div>

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden items-center gap-2 md:flex">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5">
              <Building2 className="h-3.5 w-3.5 text-muted" />
              <span className="text-xs font-medium text-fg">Diskominfo Ciamis</span>
              <ChevronDown className="h-3 w-3 text-muted" />
            </div>
            <span className="text-muted/40">/</span>
            <span className="text-xs font-medium text-muted">Portal Keamanan</span>
          </div>

          <div className="flex-1" />

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-xs text-muted transition-colors hover:border-accent/40 hover:text-fg sm:flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="pr-6">Cari apa saja…</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg sm:hidden"
            aria-label="Cari"
          >
            <Search className="h-4 w-4" />
          </button>

          <a
            href="mailto:diskominfo@ciamiskab.go.id"
            className="hidden h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg sm:grid"
            aria-label="Bantuan"
          >
            <CircleHelp className="h-4 w-4" />
          </a>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                setUserOpen(false);
              }}
              className="relative grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
              aria-label="Notifikasi"
            >
              <Bell className="h-4 w-4" />
              {counts.unreadNotifications > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-11 z-50 w-[340px] animate-pop overflow-hidden rounded-xl border border-line bg-card shadow-2xl">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <p className="text-sm font-semibold">Notifikasi</p>
                    <form action={markAllNotificationsRead}>
                      <button className="text-[11px] font-medium text-accent hover:underline">Tandai semua dibaca</button>
                    </form>
                  </div>
                  <div className="max-h-[360px] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-muted">Belum ada notifikasi.</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.link ?? "/notifications"}
                          onClick={() => setNotifOpen(false)}
                          className={cn(
                            "flex gap-3 border-b border-line/60 px-4 py-3 transition-colors last:border-0 hover:bg-surface-2",
                            !n.isRead && "bg-accent/[0.04]",
                          )}
                        >
                          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", notifTone[n.type] ?? "bg-indigo-500")} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-fg">{n.title}</span>
                            <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-muted">{n.message}</span>
                            <span className="mt-1 block text-[10px] text-muted/70">{fromNow(n.createdAt)}</span>
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                  <Link
                    href="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="block border-t border-line py-2.5 text-center text-[11px] font-medium text-accent hover:bg-surface-2"
                  >
                    Lihat semua notifikasi
                  </Link>
                </div>
              </>
            )}
          </div>

          <ThemeToggle />

          <div className="relative ml-1">
            <button
              type="button"
              onClick={() => {
                setUserOpen((o) => !o);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg p-0.5 transition-opacity hover:opacity-85"
            >
              <span
                className="grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold text-white ring-2 ring-surface"
                style={{ background: `linear-gradient(135deg, ${user.avatarColor}, #8b5cf6)` }}
              >
                {initials(user.name)}
              </span>
              <ChevronDown className="hidden h-3 w-3 text-muted sm:block" />
            </button>
            {userOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setUserOpen(false)} />
                <div className="absolute right-0 top-11 z-50 w-60 animate-pop overflow-hidden rounded-xl border border-line bg-card shadow-2xl">
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-[11px] text-muted">{user.email}</p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <span className={cn("badge", roleMeta.className)}>{roleMeta.label}</span>
                    </div>
                  </div>
                  <div className="p-1.5">
                    <Link href="/settings" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg">
                      <UserCog className="h-3.5 w-3.5" /> Profil & pengaturan
                    </Link>
                    <Link href="/notifications" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg">
                      <Bell className="h-3.5 w-3.5" /> Notifikasi
                    </Link>
                    <a href="mailto:diskominfo@ciamiskab.go.id" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg">
                      <CircleHelp className="h-3.5 w-3.5" /> Bantuan
                    </a>
                  </div>
                  <form action={logoutAction} className="border-t border-line p-1.5">
                    <button className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10 dark:text-rose-400">
                      <LogOut className="h-3.5 w-3.5" /> Keluar
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}