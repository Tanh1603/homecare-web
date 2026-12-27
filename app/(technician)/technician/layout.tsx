import Image from "next/image";
import Link from "next/link";
import { requireTechnician } from "@/shared/auth/guards";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import {
  TechnicianAccountDropdown,
  TechnicianMobileBottomNav,
  TechnicianNavLinks,
  TechnicianNotificationDropdown,
} from "@/features/technician/components/technician-header-controls";

export const dynamic = "force-dynamic";

export default async function TechnicianLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireTechnician("/technician");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b border-white/15 bg-[#0F7A3A] text-white shadow-xs dark:bg-[#0D3D22]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr] lg:px-8">
          <Link href="/technician" className="flex w-fit shrink-0 items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-white p-1 shadow-2xs">
              <Image
                src="/homecare-logo.svg"
                alt="HomeCare Kỹ thuật viên"
                width={28}
                height={28}
                className="size-7 object-contain"
                priority
              />
            </span>
            <span className="text-base font-bold tracking-tight text-white">
              HomeCare KTV
            </span>
          </Link>

          <div className="hidden justify-center md:flex">
            <TechnicianNavLinks />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
            <div className="[&_button]:h-9 [&_button]:w-9 [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:text-white [&_button]:hover:bg-white/20">
              <ThemeToggle singleButton />
            </div>

            <TechnicianNotificationDropdown />
            <div className="hidden md:block">
              <TechnicianAccountDropdown email={auth.email} roles={auth.roles} />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
        {children}
      </main>

      <TechnicianMobileBottomNav />
    </div>
  );
}
