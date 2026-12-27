"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  QueryClientContext,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Award,
  Bell,
  Briefcase,
  Calendar,
  ChevronDown,
  History,
  LogOut,
  User,
} from "lucide-react";
import { formatRoleLabel } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { Badge } from "@/shared/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { NotificationBellDropdown } from "@/shared/ui/notification-bell-dropdown";
import { cn } from "@/shared/lib/utils";

const TECH_NAV = [
  { href: "/technician", label: "Điều phối", icon: Briefcase, exact: true },
  { href: "/technician/schedule", label: "Ca trực", icon: Calendar, exact: false },
  { href: "/technician/history", label: "Lịch sử", icon: History, exact: false },
  { href: "/technician/profile", label: "Hồ sơ KTV", icon: User, exact: false },
];

export function TechnicianNavLinks() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="Điều hướng kỹ thuật viên"
      className="hidden md:flex items-center gap-5 text-sm font-medium text-white/85"
    >
      {TECH_NAV.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href || pathname.startsWith("/technician/jobs/")
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 transition-colors hover:text-white",
              active && "font-semibold text-white underline underline-offset-4"
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function TechnicianNotificationDropdownLive() {
  const api = React.useMemo(
    () => ({
      getUnreadCount: () => technicianClientApi.getUnreadNotificationCount(),
      listNotifications: () => technicianClientApi.listNotifications(),
      markNotificationRead: (id: string) =>
        technicianClientApi.markNotificationRead(id),
      markAllNotificationsRead: () =>
        technicianClientApi.markAllNotificationsRead(),
    }),
    []
  );

  return (
    <NotificationBellDropdown
      portal="technician"
      queryKeyPrefix="technician-notifications"
      emptyText="Chưa có thông báo điều phối nào."
      fallbackTitle="Thông báo công việc"
      api={api}
    />
  );
}

export function TechnicianNotificationDropdown() {
  const queryClient = React.useContext(QueryClientContext);
  if (!queryClient) {
    return (
      <button
        type="button"
        aria-label="Thông báo"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
      >
        <Bell className="size-5" aria-hidden="true" />
      </button>
    );
  }
  return <TechnicianNotificationDropdownLive />;
}

function getInitials(email?: string | null): string {
  if (!email) return "KT";
  return (email.split("@")[0] ?? "KT").slice(0, 2).toUpperCase();
}

function TechnicianAccountDropdownLive({
  email,
  roles,
}: {
  email?: string | null;
  roles: string[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if already signed out
    }
    queryClient.clear();
    router.push("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menu tài khoản kỹ thuật viên"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 pl-1.5 pr-2.5 text-white transition-colors hover:bg-white/20"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0F7A3A]">
            {getInitials(email)}
          </span>
          <ChevronDown className="size-3.5 text-white/85" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64 p-1.5">
        <div className="px-2.5 py-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {email || "Kỹ thuật viên HomeCare"}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(roles.length > 0 ? roles : ["TECHNICIAN"]).map((r) => (
              <Badge key={r} variant="secondary" className="text-[10px]">
                {formatRoleLabel(r)}
              </Badge>
            ))}
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/technician">
              <Briefcase className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Danh sách công việc</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/technician/schedule">
              <Calendar className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Lịch làm việc & đổi ca</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/technician/history">
              <History className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Lịch sử hoàn tất</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/technician/profile">
              <Award className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Hồ sơ & Chứng chỉ</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={handleSignOut}
          className="text-destructive-text focus:bg-destructive/10 focus:text-destructive-text"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span>Đăng xuất</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TechnicianAccountDropdown({
  email,
  roles,
}: {
  email?: string | null;
  roles: string[];
}) {
  const queryClient = React.useContext(QueryClientContext);
  if (!queryClient) {
    return (
      <Link
        href="/technician/profile"
        className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white"
      >
        <User className="size-4" aria-hidden="true" />
        <span>Hồ sơ</span>
      </Link>
    );
  }
  return <TechnicianAccountDropdownLive email={email} roles={roles} />;
}

export function TechnicianMobileBottomNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="Điều hướng di động kỹ thuật viên"
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {TECH_NAV.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href || pathname.startsWith("/technician/jobs/")
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors",
              active
                ? "font-semibold text-primary-text"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
