import Link from "next/link";
import { Search, Star } from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function ServicesCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const { q, category } = await searchParams;
  const auth = await getServerAuthContext().catch(() => null);
  const [categories, services] = await Promise.all([
    storefrontServerApi.listCategories().catch(() => []),
    storefrontServerApi.listServices({ q, category, size: 24 }).catch(() => []),
  ]);

  const categoryNameByCode = new Map(
    categories.map((cat) => [cat.code.trim().toUpperCase(), cat.name])
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold tracking-tight">Dịch vụ gia đình</h1>
        <form action="/services" method="get" className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q ?? ""} placeholder="Tìm dịch vụ..." className="pl-9 bg-surface" />
          </div>
          {category ? <input type="hidden" name="category" value={category} /> : null}
          <Button type="submit">Tìm</Button>
        </form>

        {categories.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/services"
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                !category ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-foreground hover:bg-secondary"
              }`}
            >
              Tất cả
            </Link>
            {categories.map((cat) => {
              const value = cat.code || cat.name;
              const active = category === value;
              return (
                <Link
                  key={cat.id}
                  href={`/services?category=${encodeURIComponent(value)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-foreground hover:bg-secondary"
                  }`}
                >
                  {cat.name}
                </Link>
              );
            })}
          </div>
        ) : null}

        {services.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted-foreground">
            Không tìm thấy dịch vụ phù hợp.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((svc) => (
              <Link
                key={svc.id}
                href={`/services/${svc.id}`}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/60"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="secondary" className="text-[11px]">
                      {svc.categoryName ||
                        categoryNameByCode.get(svc.category.trim().toUpperCase()) ||
                        resolveServiceCategoryName(svc.category)}
                    </Badge>
                    {svc.ratingAvg != null && svc.ratingAvg > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" />
                        {svc.ratingAvg.toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-3 text-base font-semibold">{svc.name}</h2>
                  {svc.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{svc.description}</p>
                  ) : null}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="text-sm font-bold text-primary">
                    {svc.pricingMode === "QUOTE_REQUIRED" ? "Báo giá khảo sát" : formatVnd(svc.basePrice)}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">Đặt lịch →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
