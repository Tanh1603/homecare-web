import Image from "next/image";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import {
  HeaderAccountMenu,
  HeaderCartIndicator,
  HeaderNavLinks,
  HeaderNotificationIndicator,
  MobileBottomNav,
} from "@/features/storefront/components/header-indicators";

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
  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/15 bg-[#0F7A3A] text-white shadow-xs dark:bg-[#0D3D22]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr] lg:px-8">
        <Link href="/" className="flex w-fit shrink-0 items-center gap-2.5">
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

        <div className="hidden justify-center md:flex">
          <HeaderNavLinks />
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-1.5">
          <div className="[&_button]:h-9 [&_button]:w-9 [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20">
            <ThemeToggle singleButton />
          </div>

          <HeaderNotificationIndicator authenticated={authenticated} />
          <HeaderCartIndicator authenticated={authenticated} initialCount={cartCount} />

          {authenticated ? (
            <div className="hidden md:block">
              <HeaderAccountMenu email={email} roles={roles} />
            </div>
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

      <MobileBottomNav />
    </header>
  );
}
