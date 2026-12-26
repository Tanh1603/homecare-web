import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerAccountView } from "@/features/storefront/components/customer-account-view";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const auth = await requireCustomer("/account");
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">Tài khoản của tôi</h1>
        <CustomerAccountView email={auth.email} roles={auth.roles} />
      </main>
      <SiteFooter />
    </div>
  );
}
