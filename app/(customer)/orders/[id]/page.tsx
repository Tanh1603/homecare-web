import Link from "next/link";
import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerOrderDetailView } from "@/features/storefront/components/customer-order-detail-view";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paymentReturn?: string; vnp_ResponseCode?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const auth = await requireCustomer(`/orders/${id}`);
  const paymentReturnNotice = Boolean(query.paymentReturn || query.vnp_ResponseCode);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Chi tiết đơn hàng</h1>
          <Link href="/orders" className="text-sm font-medium text-primary hover:underline">
            ← Tất cả đơn hàng
          </Link>
        </div>
        <CustomerOrderDetailView orderId={id} paymentReturnNotice={paymentReturnNotice} />
      </main>
      <SiteFooter />
    </div>
  );
}
