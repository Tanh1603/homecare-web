import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, Bell, Briefcase, Calendar, History, User } from "lucide-react";
import { requireTechnician } from "@/shared/auth/guards";
import { getAvailablePortals } from "@/shared/auth/roles";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

export const dynamic = "force-dynamic";

const NAV_ITEMS = [
  { href: "/technician", label: "Công việc", icon: Briefcase },
  { href: "/technician/schedule", label: "Lịch làm việc", icon: Calendar },
  { href: "/technician/history", label: "Lịch sử", icon: History },
  { href: "/technician/profile", label: "Hồ sơ", icon: User },
  { href: "/technician/notifications", label: "Thông báo", icon: Bell },
];

export default async function TechnicianLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireTechnician("/technician");
  const portals = getAvailablePortals(auth.roles);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-5">
            <Link href="/technician" className="flex items-center gap-2 shrink-0">
              <Image
                src="/homecare-logo.svg"
                alt="HomeCare Kỹ thuật viên"
                width={30}
                height={30}
                className="size-7.5 rounded-lg object-contain"
              />
              <span className="text-sm font-bold tracking-tight">HomeCare KTV</span>
            </Link>
            <nav aria-label="Điều hướng kỹ thuật viên" className="hidden md:flex items-center gap-4 text-sm">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <Icon className="size-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {portals.length > 1 ? (
              <div className="hidden sm:flex items-center gap-1 rounded-lg border border-border bg-surface-secondary p-1 text-xs">
                <ArrowLeftRight className="ml-1 size-3 text-muted-foreground" aria-hidden="true" />
                {portals.map((p) => (
                  <Link
                    key={p.id}
                    href={p.href}
                    className="rounded-md px-2 py-1 text-muted-foreground hover:bg-surface hover:text-foreground"
                  >
                    {p.label}
                  </Link>
                ))}
              </div>
            ) : null}
            <ThemeToggle singleButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-20 sm:px-6 lg:px-8 md:pb-8">
        {children}
      </main>

      <nav
        aria-label="Điều hướng di động kỹ thuật viên"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-border bg-surface/95 px-2 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map((item) => (
          <Link key={item.href} href={item.href} className="text-[11px] font-medium text-muted-foreground hover:text-primary">
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
