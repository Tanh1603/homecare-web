import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerAiView } from "@/features/storefront/components/customer-ai-view";

export const dynamic = "force-dynamic";

export default async function AiAssistantPage() {
  const auth = await requireCustomer("/ai");
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">AI Tư vấn HomeCare</h1>
        <CustomerAiView />
      </main>
      <SiteFooter />
    </div>
  );
}
