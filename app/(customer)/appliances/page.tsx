import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerAppliancesView } from "@/features/storefront/components/customer-appliances-view";

export const dynamic = "force-dynamic";

export default async function AppliancesPage() {
  const auth = await requireCustomer("/appliances");
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:py-8 md:pb-12 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">Hộ gia đình, Địa chỉ & Thiết bị</h1>
        <CustomerAppliancesView />
      </main>
      <SiteFooter />
    </div>
  );
}
