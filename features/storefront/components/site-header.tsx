import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, LogIn } from "lucide-react";
import { getAvailablePortals } from "@/shared/auth/roles";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import {
  HeaderAccountMenu,
  HeaderCartIndicator,
  HeaderNavLinks,
  HeaderNotificationIndicator,
  MobileBottomNav,
} from "@/features/storefront/components/header-indicators";
import { HeaderSearchBar } from "@/features/storefront/components/header-search-bar";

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
    <header className="sticky top-0 z-40 w-full border-b border-white/15 bg-[#0F7A3A] text-white shadow-xs dark:bg-[#0D3D22]">
      {/* Tier 1: Compact utility bar (Shopee-style) */}
      <div className="hidden border-b border-white/10 md:block">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <HeaderNavLinks />

          <div className="flex items-center gap-3 text-xs text-white/85">
            {showPortalSwitcher ? (
              <div className="flex items-center gap-1.5">
                <ArrowLeftRight className="size-3 text-white/70" aria-hidden="true" />
                {portals.map((p) => (
                  <Link
                    key={p.id}
                    href={p.href}
                    className="rounded px-1.5 py-0.5 font-medium transition-colors hover:bg-white/15 hover:text-white"
                  >
                    {p.label}
                  </Link>
                ))}
              </div>
            ) : (
              <Link
                href="/org"
                className="font-medium transition-colors hover:text-white"
              >
                Dành cho đối tác
              </Link>
            )}

            <span className="h-3 w-px bg-white/25" aria-hidden="true" />

            <Link href="/bookings" className="font-medium transition-colors hover:text-white">
              Đơn / Lịch hẹn
            </Link>

            <div className="[&_button]:h-6 [&_button]:w-6 [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20">
              <ThemeToggle singleButton />
            </div>
          </div>
        </div>
      </div>

      {/* Tier 2: Main bar — Logo + Wide Search + Bell + Cart + Avatar */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-5 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white p-1 shadow-2xs">
            <Image
              src="/homecare-logo.svg"
              alt="HomeCare"
              width={28}
              height={28}
              className="size-7 object-contain"
              priority
            />
          </span>
          <span className="text-lg font-bold tracking-tight text-white">
            HomeCare
          </span>
        </Link>

        <HeaderSearchBar className="hidden min-w-0 flex-1 max-w-2xl md:block" />

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <div className="md:hidden [&_button]:h-9 [&_button]:w-9 [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20">
            <ThemeToggle singleButton />
          </div>

          <HeaderNotificationIndicator authenticated={authenticated} />
          <HeaderCartIndicator authenticated={authenticated} initialCount={cartCount} />

          {authenticated ? (
            <HeaderAccountMenu email={email} roles={roles} />
          ) : (
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-[#0F7A3A] shadow-2xs transition-colors hover:bg-white/90"
            >
              <LogIn className="size-3.5" aria-hidden="true" />
              <span>Đăng nhập</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile search bar row */}
      <div className="border-t border-white/10 px-4 py-2 md:hidden">
        <HeaderSearchBar />
      </div>

      <MobileBottomNav />
    </header>
  );
}
