"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck,
  ChevronRight,
  Cpu,
  LogOut,
  MapPin,
  Package,
  Sparkles,
} from "lucide-react";
import { formatRoleLabel } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { AddressesSection } from "@/features/storefront/components/addresses-section";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";

function getInitials(email?: string | null): string {
  if (!email) return "HC";
  return (email.split("@")[0] ?? "HC").slice(0, 2).toUpperCase();
}

function HubMenuRow({
  href,
  icon: Icon,
  title,
  subtitle,
  badge,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  badge?: string | number;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-secondary"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{title}</p>
          {subtitle ? (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {badge !== undefined ? (
          <Badge variant="secondary" className="text-[11px] tabular-nums">
            {badge}
          </Badge>
        ) : null}
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </div>
    </Link>
  );
}

export function CustomerAccountView({
  email,
  roles,
  initialSection = null,
}: {
  email: string;
  roles: string[];
  initialSection?: "addresses" | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if session is already cleared
    }
    queryClient.clear();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      {/* Mobile (< md): Mobile-app style Hub menu or focused Sổ địa chỉ view */}
      <div className="flex flex-col gap-5 md:hidden">
        {initialSection === "addresses" ? (
          <>
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="-ml-2 gap-1.5">
                <Link href="/account">
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Tài khoản
                </Link>
              </Button>
            </div>
            <AddressesSection />
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold tracking-tight">Tài khoản của tôi</h1>

            <Card>
              <CardContent className="flex items-center gap-3.5 py-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0F7A3A] text-sm font-bold text-white dark:bg-[#166534]">
                  {getInitials(email)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">
                    {email || "Khách hàng HomeCare"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(roles.length > 0 ? roles : ["CUSTOMER"]).map((r) => (
                      <Badge key={r} variant="secondary" className="text-[11px]">
                        {formatRoleLabel(r)}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-2">
              <p className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Gia đình & Thiết bị
              </p>
              <Card className="overflow-hidden">
                <div className="divide-y divide-border-subtle">
                  <HubMenuRow
                    href="/appliances"
                    icon={Cpu}
                    title="Hộ gia đình & Thiết bị"
                    subtitle="Quản lý nhà, địa chỉ, máy lạnh, máy giặt"
                  />
                  <HubMenuRow
                    href="/account?section=addresses"
                    icon={MapPin}
                    title="Sổ địa chỉ"
                    subtitle="Địa chỉ sửa chữa & nhận hàng"
                    badge={addresses.length}
                  />
                </div>
              </Card>
            </div>

            <div className="space-y-2">
              <p className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Hoạt động của tôi
              </p>
              <Card className="overflow-hidden">
                <div className="divide-y divide-border-subtle">
                  <HubMenuRow
                    href="/bookings"
                    icon={CalendarCheck}
                    title="Lịch hẹn dịch vụ"
                    subtitle="Theo dõi thợ, tiến độ & nghiệm thu"
                  />
                  <HubMenuRow
                    href="/orders"
                    icon={Package}
                    title="Đơn hàng của tôi"
                    subtitle="Giao hàng, thanh toán & đổi trả"
                  />
                  <HubMenuRow
                    href="/ai"
                    icon={Sparkles}
                    title="AI Tư vấn sự cố"
                    subtitle="Chẩn đoán nhanh & gợi ý dịch vụ"
                  />
                </div>
              </Card>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleSignOut}
              className="h-11 w-full gap-2 text-destructive-text hover:bg-destructive/10 hover:text-destructive-text"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Đăng xuất
            </Button>
          </>
        )}
      </div>

      {/* Desktop (md+): Sổ địa chỉ directly without repeating the profile card from header dropdown */}
      <div className="hidden flex-col gap-6 md:flex">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Sổ địa chỉ</h1>
          <Button asChild size="sm" variant="outline">
            <Link href="/appliances">Quản lý Hộ gia đình & Thiết bị</Link>
          </Button>
        </div>
        <AddressesSection />
      </div>
    </>
  );
}
