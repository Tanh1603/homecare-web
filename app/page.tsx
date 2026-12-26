import Link from "next/link";
import { ArrowRight, Search, Star, Wrench, Package } from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import {
  formatVnd,
  storefrontServerApi,
  type ProductItem,
  type ServiceCategoryItem,
  type ServiceItem,
} from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const auth = await getServerAuthContext().catch(() => null);

  const [categories, services, products] = await Promise.all([
    storefrontServerApi.listCategories().catch((): ServiceCategoryItem[] => []),
    storefrontServerApi.listServices({ size: 6 }).catch((): ServiceItem[] => []),
    storefrontServerApi.listProducts({ size: 6 }).catch((): ProductItem[] => []),
  ]);

  const categoryNameByCode = new Map(
    categories.map((cat) => [cat.code.trim().toUpperCase(), cat.name])
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader
        authenticated={Boolean(auth)}
        email={auth?.email}
        roles={auth?.roles ?? []}
      />

      <main className="flex-1">
        {/* Compact single-fold Hero */}
        <section className="border-b border-border/70 bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                Dịch vụ & thiết bị gia đình đáng tin cậy
              </h1>
              <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
                Tìm thợ sửa chữa, bảo trì và linh kiện chính hãng cho ngôi nhà của bạn.
              </p>

              <form action="/services" method="get" className="mt-5 flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    name="q"
                    type="search"
                    placeholder="Tìm dịch vụ (vệ sinh máy lạnh, sửa tủ lạnh...)"
                    className="h-11 pl-9 bg-background"
                  />
                </div>
                <Button type="submit" className="h-11 px-5">
                  Tìm kiếm
                </Button>
              </form>

              {categories.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {categories.slice(0, 8).map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/services?category=${encodeURIComponent(cat.code || cat.name)}`}
                      className="rounded-full border border-border bg-surface-secondary px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* Featured Services */}
        <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Wrench className="size-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                Dịch vụ nổi bật
              </h2>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Xem tất cả
              <ArrowRight className="size-4" />
            </Link>
          </div>

          {services.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Chưa có dịch vụ nào khả dụng. Vui lòng thử lại sau.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((svc) => (
                <Link
                  key={svc.id}
                  href={`/services/${svc.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="secondary" className="text-[11px] font-medium">
                        {svc.categoryName ||
                          categoryNameByCode.get(svc.category.trim().toUpperCase()) ||
                          resolveServiceCategoryName(svc.category)}
                      </Badge>
                      {svc.ratingAvg != null && svc.ratingAvg > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
                          <Star className="size-3.5 fill-amber-400 text-amber-400" />
                          {svc.ratingAvg.toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-3 line-clamp-2 text-base font-semibold text-foreground group-hover:text-primary">
                      {svc.name}
                    </h3>
                    {svc.providerName ? (
                      <p className="mt-1 text-xs text-muted-foreground">{svc.providerName}</p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                    <span className="text-sm font-bold text-primary">
                      {svc.pricingMode === "QUOTE_REQUIRED" ? "Báo giá khảo sát" : formatVnd(svc.basePrice)}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground group-hover:text-primary">
                      Chi tiết →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Featured Products */}
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Package className="size-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                Thiết bị & linh kiện
              </h2>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Xem tất cả
              <ArrowRight className="size-4" />
            </Link>
          </div>

          {products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Chưa có sản phẩm nào khả dụng. Vui lòng thử lại sau.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((prod) => (
                <Link
                  key={prod.id}
                  href={`/products/${prod.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[11px] font-medium">
                        {prod.brand}
                      </Badge>
                      {prod.installable ? (
                        <Badge className="bg-accent text-accent-foreground text-[11px] hover:bg-accent">
                          Hỗ trợ lắp đặt
                        </Badge>
                      ) : null}
                    </div>
                    <h3 className="mt-3 line-clamp-2 text-base font-semibold text-foreground group-hover:text-primary">
                      {prod.name}
                    </h3>
                    {prod.merchantName ? (
                      <p className="mt-1 text-xs text-muted-foreground">{prod.merchantName}</p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                    <span className="text-sm font-bold text-primary">
                      {formatVnd(prod.unitPrice)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {prod.availableQty > 0 ? `Còn ${prod.availableQty}` : "Hết hàng"}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
