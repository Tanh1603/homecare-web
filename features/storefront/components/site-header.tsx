import Image from "next/image";
import Link from "next/link";
import { ShoppingCart, ClipboardList, ArrowLeftRight, LogIn, User } from "lucide-react";
import { getAvailablePortals } from "@/shared/auth/roles";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { Button } from "@/shared/ui/button";

export interface SiteHeaderProps {
  authenticated: boolean;
  email?: string | null;
  roles?: string[];
  cartCount?: number;
}

export function SiteHeader({
  authenticated,
  email,
  roles = [],
  cartCount = 0,
}: SiteHeaderProps) {
  const portals = authenticated ? getAvailablePortals(roles) : [];
  const showPortalSwitcher = portals.length > 1;

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <Image
              src="/homecare-logo.svg"
              alt="HomeCare"
              width={32}
              height={32}
              className="size-8 rounded-lg object-contain"
              priority
            />
            <span className="text-base font-bold tracking-tight text-foreground">
              HomeCare
            </span>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-5 text-sm font-medium text-muted-foreground">
            <Link href="/services" className="transition-colors hover:text-primary">
              Dịch vụ
            </Link>
            <Link href="/products" className="transition-colors hover:text-primary">
              Sản phẩm
            </Link>
            <Link href="/ai" className="transition-colors hover:text-primary">
              AI Tư vấn
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/cart"
            aria-label="Giỏ hàng"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/80 bg-surface text-foreground transition-colors hover:bg-secondary"
          >
            <ShoppingCart className="size-4" />
            {authenticated && cartCount > 0 ? (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            ) : null}
          </Link>

          <Link
            href="/bookings"
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <ClipboardList className="size-3.5" />
            <span>Đơn / Lịch</span>
          </Link>

          {showPortalSwitcher ? (
            <div className="hidden lg:flex items-center gap-1 rounded-lg border border-border/80 bg-surface-secondary p-1 text-xs">
              <ArrowLeftRight className="ml-1 size-3 text-muted-foreground" aria-hidden="true" />
              {portals.map((p) => (
                <Link
                  key={p.id}
                  href={p.href}
                  className="rounded-md px-2 py-1 font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                >
                  {p.label}
                </Link>
              ))}
            </div>
          ) : (
            <Link
              href="/org"
              className="hidden md:inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              Dành cho đối tác
            </Link>
          )}

          <ThemeToggle singleButton />

          {authenticated ? (
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link href="/account" title={email ?? "Tài khoản"}>
                <User className="size-3.5" />
                <span className="hidden sm:inline">Tài khoản</span>
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm" className="gap-1.5">
              <Link href="/login">
                <LogIn className="size-3.5" />
                <span>Đăng nhập</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Compact mobile bottom nav bar */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-border bg-surface/95 px-2 backdrop-blur md:hidden"
      >
        <Link href="/" className="text-xs font-medium text-foreground">Trang chủ</Link>
        <Link href="/services" className="text-xs font-medium text-muted-foreground hover:text-foreground">Dịch vụ</Link>
        <Link href="/products" className="text-xs font-medium text-muted-foreground hover:text-foreground">Sản phẩm</Link>
        <Link href="/ai" className="text-xs font-medium text-muted-foreground hover:text-foreground">AI</Link>
        <Link href="/account" className="text-xs font-medium text-muted-foreground hover:text-foreground">Tài khoản</Link>
      </nav>
    </header>
  );
}
