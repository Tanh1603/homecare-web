import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerAccountView } from "@/features/storefront/components/customer-account-view";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const [auth, sp] = await Promise.all([
    requireCustomer("/account"),
    searchParams,
  ]);

  const initialSection = sp.section === "addresses" ? "addresses" : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:py-8 md:pb-12 lg:px-8">
        <CustomerAccountView
          email={auth.email}
          roles={auth.roles}
          initialSection={initialSection}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
