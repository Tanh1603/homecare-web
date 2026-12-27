import { redirect } from "next/navigation";
import { getServerAuthContext } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerBookingDetailView } from "@/features/storefront/components/customer-booking-detail-view";

export const dynamic = "force-dynamic";

export default async function CustomerBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getServerAuthContext().catch(() => null);
  if (!auth) {
    redirect(`/login?next=${encodeURIComponent(`/bookings/${id}`)}`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <CustomerBookingDetailView bookingId={id} />
      </main>
      <SiteFooter />
    </div>
  );
}
