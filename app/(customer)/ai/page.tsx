import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { CustomerAiView } from "@/features/storefront/components/customer-ai-view";

export const dynamic = "force-dynamic";

export default async function AiAssistantPage() {
  const auth = await requireCustomer("/ai");
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-muted/20 text-foreground dark:bg-background">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden pb-16 sm:px-6 sm:py-4 md:pb-5 lg:px-8">
        <CustomerAiView />
      </main>
    </div>
  );
}
