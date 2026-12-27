import Link from "next/link";
import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerBookingsView } from "@/features/storefront/components/customer-bookings-view";

export const dynamic = "force-dynamic";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ serviceId?: string; tab?: string }>;
}) {
  const { serviceId, tab } = await searchParams;
  const auth = await requireCustomer("/bookings");
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">
            {serviceId ? "Đặt lịch dịch vụ" : "Lịch hẹn dịch vụ"}
          </h1>
          <Link href="/orders" className="text-sm font-medium text-primary-text hover:underline">
            Xem đơn hàng →
          </Link>
        </div>
        <CustomerBookingsView
          initialServiceId={serviceId}
          initialMode={tab === "quotes" ? "quotes" : "bookings"}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
