"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  QueryClientContext,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Bell,
  CalendarCheck,
  Check,
  ChevronDown,
  Cpu,
  Home,
  LogOut,
  MapPin,
  Package,
  ShoppingCart,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { formatRoleLabel, getAvailablePortals } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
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
      className="flex items-center gap-4 text-xs font-medium text-white/85"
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
  const queryClient = useQueryClient();
  const { data: notifications = [], refetch, isFetching } = useQuery({
    queryKey: ["customer-notifications"],
    queryFn: () => customerClientApi.listNotifications(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => customerClientApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-notifications"] });
    },
    onError: () => toast.error("Không thể cập nhật trạng thái thông báo"),
  });

  const unread = notifications.filter((n) => !n.read).length;
  const label = unread > 0 ? `Thông báo (${unread} chưa đọc)` : "Thông báo";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-none text-white shadow-xs tabular-nums"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-foreground">Thông báo</span>
            {unread > 0 ? (
              <Badge variant="secondary" className="text-[11px]">
                {unread} mới
              </Badge>
            ) : null}
          </div>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
            className="text-xs font-medium text-primary-text hover:underline disabled:opacity-50"
          >
            {isFetching ? "Đang tải..." : "Làm mới"}
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-border-subtle">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              Chưa có thông báo nào.
            </div>
          ) : (
            notifications.slice(0, 20).map((n) => (
              <div
                key={n.id}
                className={cn(
                  "flex items-start justify-between gap-2.5 px-3.5 py-3 text-xs transition-colors hover:bg-surface-secondary",
                  !n.read && "bg-accent/35"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {!n.read ? (
                      <span
                        className="size-2 shrink-0 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                    <p
                      className={cn(
                        "truncate text-xs",
                        n.read ? "text-muted-foreground" : "font-semibold text-foreground"
                      )}
                    >
                      {n.title || "Thông báo HomeCare"}
                    </p>
                  </div>
                  {n.message ? (
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{n.message}</p>
                  ) : null}
                </div>
                {!n.read ? (
                  <button
                    type="button"
                    disabled={markReadMut.isPending}
                    onClick={() => markReadMut.mutate(n.id)}
                    aria-label="Đánh dấu đã đọc"
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-primary-text hover:bg-secondary"
                  >
                    <Check className="size-3" aria-hidden="true" />
                    Đọc
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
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
      <Link
        href="/account#notifications"
        aria-label="Thông báo"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
      >
        <Bell className="size-5" aria-hidden="true" />
      </Link>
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
  const portals = getAvailablePortals(roles);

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
            <Link href="/account">
              <MapPin className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Hồ sơ & Sổ địa chỉ</span>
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
            <Link href="/appliances">
              <Cpu className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>Thiết bị gia đình</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/ai">
              <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>AI Tư vấn sự cố</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        {portals.length > 1 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-1.5">
              <ArrowLeftRight className="size-3" aria-hidden="true" />
              Chuyển cổng làm việc
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              {portals.map((p) => (
                <DropdownMenuItem key={p.id} asChild>
                  <Link href={p.href}>{p.label}</Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        ) : null}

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
  { href: "/", label: "Trang chủ", icon: Home, exact: true },
  { href: "/services", label: "Dịch vụ", icon: Wrench, exact: false },
  { href: "/products", label: "Sản phẩm", icon: Package, exact: false },
  { href: "/ai", label: "AI", icon: Sparkles, exact: false },
  { href: "/account", label: "Tài khoản", icon: User, exact: false },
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
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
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
