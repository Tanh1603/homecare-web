import Link from "next/link";
import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerOrdersView } from "@/features/storefront/components/customer-orders-view";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const auth = await requireCustomer("/orders");
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Đơn hàng của tôi</h1>
          <Link href="/bookings" className="text-sm font-medium text-primary-text hover:underline">
            Xem lịch hẹn →
          </Link>
        </div>
        <CustomerOrdersView />
      </main>
      <SiteFooter />
    </div>
  );
}
