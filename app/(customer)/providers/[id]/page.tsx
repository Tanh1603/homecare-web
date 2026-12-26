import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, Star } from "lucide-react";
import { getServerAuthContext } from "@/shared/auth/guards";
import { storefrontServerApi } from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";

export const dynamic = "force-dynamic";

export default async function ProviderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getServerAuthContext().catch(() => null);
  const provider = await storefrontServerApi.getProvider(id).catch(() => null);
  if (!provider) notFound();
  const reviews = await storefrontServerApi.listProviderReviews(provider.id).catch(() => []);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/services" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Quay lại dịch vụ
        </Link>
        <div className="mt-5 rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold">{provider.displayName || provider.name}</h1>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
              <ShieldCheck className="size-4" />
              Đối tác đã xác minh
            </span>
          </div>
          {provider.description ? (
            <p className="mt-3 text-sm text-muted-foreground">{provider.description}</p>
          ) : null}
          <h2 className="mt-8 text-base font-semibold">Đánh giá dịch vụ</h2>
          {reviews.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Chưa có đánh giá công khai.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-lg border border-border-subtle p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{rev.authorName || "Khách hàng"}</span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      {rev.rating}/5
                    </span>
                  </div>
                  {rev.comment ? <p className="mt-1.5 text-sm text-muted-foreground">{rev.comment}</p> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
