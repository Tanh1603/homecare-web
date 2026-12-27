"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  QueryClientContext,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Bell,
  CalendarCheck,
  ChevronDown,
  Cpu,
  Home,
  LogOut,
  Package,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { formatRoleLabel } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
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

const DESKTOP_NAV = [
  { href: "/services", label: "Dịch vụ" },
  { href: "/products", label: "Sản phẩm" },
  { href: "/ai", label: "AI Tư vấn" },
];

export function HeaderNavLinks() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="Điều hướng chính"
      className="flex items-center gap-7 text-sm font-medium text-white/85"
    >
      {DESKTOP_NAV.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "transition-colors hover:text-white",
              active && "font-semibold text-white underline underline-offset-4"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Cart Indicator                                                             */
/* -------------------------------------------------------------------------- */

function CartIndicatorLive({
  authenticated,
  initialCount,
}: {
  authenticated: boolean;
  initialCount: number;
}) {
  const { data: cart } = useQuery({
    queryKey: ["customer-cart"],
    queryFn: () => customerClientApi.getCart(),
    enabled: authenticated,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const count = authenticated ? (cart?.totalQuantity ?? initialCount) : 0;
  return <CartIndicatorView authenticated={authenticated} count={count} />;
}

function CartIndicatorView({
  authenticated,
  count,
}: {
  authenticated: boolean;
  count: number;
}) {
  const label = count > 0 ? `Giỏ hàng (${count} sản phẩm)` : "Giỏ hàng";

  return (
    <Link
      href="/cart"
      aria-label={label}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
    >
      <ShoppingCart className="size-5" aria-hidden="true" />
      <span role="status" aria-live="polite" className="sr-only">
        {count > 0 ? `Giỏ hàng có ${count} sản phẩm` : "Giỏ hàng trống"}
      </span>
      {authenticated && count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold leading-none text-[#0F7A3A] shadow-xs tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export function HeaderCartIndicator({
  authenticated,
  initialCount = 0,
}: {
  authenticated: boolean;
  initialCount?: number;
}) {
  const queryClient = React.useContext(QueryClientContext);
  if (!queryClient) {
    return (
      <CartIndicatorView
        authenticated={authenticated}
        count={authenticated ? initialCount : 0}
      />
    );
  }
  return (
    <CartIndicatorLive authenticated={authenticated} initialCount={initialCount} />
  );
}

/* -------------------------------------------------------------------------- */
/* Facebook-style Notification Dropdown                                       */
/* -------------------------------------------------------------------------- */

function NotificationDropdownLive() {
  const api = React.useMemo(
    () => ({
      getUnreadCount: () => customerClientApi.getUnreadNotificationCount(),
      listNotifications: () => customerClientApi.listNotifications(),
      markNotificationRead: (id: string) =>
        customerClientApi.markNotificationRead(id),
      markAllNotificationsRead: () =>
        customerClientApi.markAllNotificationsRead(),
    }),
    []
  );

  return (
    <NotificationBellDropdown
      portal="customer"
      queryKeyPrefix="customer-notifications"
      emptyText="Chưa có thông báo nào."
      fallbackTitle="Thông báo HomeCare"
      api={api}
    />
  );
}

export function HeaderNotificationIndicator({
  authenticated,
}: {
  authenticated: boolean;
}) {
  const queryClient = React.useContext(QueryClientContext);
  if (!authenticated) return null;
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
  return <NotificationDropdownLive />;
}

/* -------------------------------------------------------------------------- */
/* Facebook-style Account Dropdown                                            */
/* -------------------------------------------------------------------------- */

function getInitials(email?: string | null): string {
  if (!email) return "HC";
  const name = email.split("@")[0] ?? "HC";
  return name.slice(0, 2).toUpperCase();
}

function AccountMenuLive({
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
          aria-label="Menu tài khoản"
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
            {email || "Khách hàng HomeCare"}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(roles.length > 0 ? roles : ["CUSTOMER"]).map((r) => (
              <Badge key={r} variant="secondary" className="text-[10px]">
                {formatRoleLabel(r)}
              </Badge>
            ))}
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/appliances">
              <Cpu className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Hộ gia đình, Địa chỉ & Thiết bị</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/bookings">
              <CalendarCheck className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Lịch hẹn của tôi</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/orders">
              <Package className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Đơn hàng của tôi</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/ai">
              <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>AI Tư vấn sự cố</span>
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

export function HeaderAccountMenu({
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
        href="/account"
        title={email ?? "Tài khoản"}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
      >
        <User className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Tài khoản</span>
      </Link>
    );
  }
  return <AccountMenuLive email={email} roles={roles} />;
}

/* -------------------------------------------------------------------------- */
/* Mobile Bottom Navigation                                                   */
/* -------------------------------------------------------------------------- */

const MOBILE_NAV = [
  { href: "/", label: "Trang chủ", icon: Home, match: (p: string) => p === "/" || p.startsWith("/products") },
  { href: "/services", label: "Dịch vụ", icon: Wrench, match: (p: string) => p === "/services" || p.startsWith("/services/") },
  { href: "/bookings", label: "Hoạt động", icon: ReceiptText, match: (p: string) => p === "/bookings" || p.startsWith("/bookings/") || p === "/orders" || p.startsWith("/orders/") },
  { href: "/appliances", label: "Thiết bị", icon: Cpu, match: (p: string) => p === "/appliances" || p.startsWith("/appliances/") },
  { href: "/account", label: "Tài khoản", icon: User, match: (p: string) => p === "/account" || p.startsWith("/account/") },
];

export function MobileBottomNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="Điều hướng di động"
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {MOBILE_NAV.map((item) => {
        const Icon = item.icon;
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-12 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors",
              active
                ? "text-primary-text font-semibold"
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
