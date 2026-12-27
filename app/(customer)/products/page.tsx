import Link from "next/link";
import { Star, X } from "lucide-react";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import {
  formatProductCategory,
  resolveProductRating,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { ProductFilterSidebar } from "@/features/storefront/components/catalog-filter-sidebar";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export default async function ProductsCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    brand?: string;
    minPrice?: string;
    maxPrice?: string;
    installable?: string;
    inStock?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const { q, category, brand, minPrice, maxPrice, installable, inStock, sort } = sp;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const auth = await getServerAuthContext().catch(() => null);
  const productsRes = await Promise.allSettled([
    storefrontServerApi.listProducts({
      q,
      category,
      minPrice,
      maxPrice,
      inStock,
      sort,
      size: PAGE_SIZE,
      page,
    }),
  ]);

  const rawProducts = productsRes[0].status === "fulfilled" ? productsRes[0].value : [];
  const loadFailed = productsRes[0].status === "rejected";

  const brands = Array.from(new Set(rawProducts.map((p) => p.brand).filter(Boolean))).sort();
  const productCategories = Array.from(
    new Map(
      rawProducts
        .filter((p) => Boolean(p.category))
        .map((p) => [p.category, { code: p.category, label: formatProductCategory(p.category) }])
    ).values()
  );

  const filtered = rawProducts.filter((p) => {
    if (brand && p.brand.toLowerCase() !== brand.toLowerCase()) return false;
    if (installable === "true" && !p.installable) return false;
    if (inStock === "true" && p.availableQty <= 0) return false;
    return true;
  });

  const products = [...filtered].sort((a, b) => {
    if (sort === "price_asc") return a.unitPrice - b.unitPrice;
    if (sort === "price_desc") return b.unitPrice - a.unitPrice;
    if (sort === "rating")
      return (resolveProductRating(b)?.rating ?? 0) - (resolveProductRating(a)?.rating ?? 0);
    return 0;
  });

  function buildUrl(overrides: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const merged = {
      q,
      category,
      brand,
      minPrice,
      maxPrice,
      installable,
      inStock,
      sort,
      page: page > 1 ? String(page) : undefined,
      ...overrides,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/products?${qs}` : "/products";
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Thiết bị & linh kiện</h1>
            {q ? (
              <div className="mt-1.5 inline-flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  Kết quả cho <strong className="text-foreground">&ldquo;{q}&rdquo;</strong>
                </span>
                <Link
                  href={buildUrl({ q: undefined, page: undefined })}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="inline-flex items-center gap-0.5 rounded-full border border-border px-2 py-0.5 text-foreground hover:bg-secondary"
                >
                  <X className="size-3" aria-hidden="true" />
                  Xóa
                </Link>
              </div>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            Hiển thị {products.length} sản phẩm
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Filter Sidebar */}
          <div className="lg:col-span-3">
            <ProductFilterSidebar
              key={`${category ?? ""}|${brand ?? ""}|${minPrice ?? ""}|${maxPrice ?? ""}|${inStock ?? ""}|${installable ?? ""}`}
              brands={brands}
              categories={productCategories}
              current={{
                q,
                category,
                brand,
                minPrice,
                maxPrice,
                inStock,
                installable,
                sort,
              }}
            />
          </div>

          {/* Right Results Column */}
          <div className="lg:col-span-9 space-y-5">
            {/* Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-medium text-muted-foreground">Sắp xếp theo:</span>
                {[
                  { value: undefined, label: "Phổ biến" },
                  { value: "price_asc", label: "Giá thấp → cao" },
                  { value: "price_desc", label: "Giá cao → thấp" },
                  { value: "rating", label: "Đánh giá cao" },
                ].map((opt) => (
                  <Link
                    key={opt.label}
                    href={buildUrl({ sort: opt.value, page: undefined })}
                    className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                      sort === opt.value
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-secondary"
                    }`}
                  >
                    {opt.label}
                  </Link>
                ))}
              </div>
            </div>

            {loadFailed ? (
              <div className="rounded-xl border border-destructive/40 bg-surface p-10 text-center text-sm text-destructive-text">
                Không thể tải danh sách sản phẩm. Vui lòng thử lại sau.
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
                <p className="text-sm text-muted-foreground">
                  Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href="/products">Xóa toàn bộ bộ lọc</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {products.map((prod) => {
                    const ratingInfo = resolveProductRating(prod);
                    return (
                      <Link
                        key={prod.id}
                        href={`/products/${prod.id}`}
                        className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm"
                      >
                        <MediaFrame
                          src={prod.imageUrl}
                          alt={prod.name}
                          aspect="1/1"
                          fit="contain"
                          kind="product"
                          imgClassName="group-hover:scale-[1.03]"
                        />
                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge variant="outline" className="text-xs">
                                {prod.brand}
                              </Badge>
                              {prod.installable ? (
                                <Badge className="bg-accent text-accent-foreground text-xs hover:bg-accent">
                                  Hỗ trợ lắp đặt
                                </Badge>
                              ) : null}
                            </div>
                            <h2 className="mt-2.5 line-clamp-2 text-sm font-semibold group-hover:text-primary-text sm:text-base">
                              {prod.name}
                            </h2>
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                              <span className="truncate">{prod.merchantName || ""}</span>
                              {ratingInfo ? (
                                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-foreground tabular-nums">
                                  <Star
                                    className="size-3.5 fill-amber-400 text-amber-400"
                                    aria-hidden="true"
                                  />
                                  {ratingInfo.rating.toFixed(1)}
                                  <span className="font-normal text-muted-foreground">
                                    ({ratingInfo.count})
                                  </span>
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="mt-3.5 flex items-center justify-between border-t border-border-subtle pt-3">
                            <span className="text-base font-bold text-primary-text tabular-nums">
                              {formatVnd(prod.unitPrice)}
                            </span>
                            <span className="text-xs font-medium text-muted-foreground">
                              {prod.availableQty > 0 ? `Còn ${prod.availableQty}` : "Hết hàng"}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {page > 1 || rawProducts.length >= PAGE_SIZE ? (
                  <div className="mt-6 flex items-center justify-center gap-3">
                    {page > 1 ? (
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={buildUrl({
                            page: page - 1 > 1 ? String(page - 1) : undefined,
                          })}
                        >
                          ← Trang trước
                        </Link>
                      </Button>
                    ) : null}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Trang {page}
                    </span>
                    {rawProducts.length >= PAGE_SIZE ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={buildUrl({ page: String(page + 1) })}>Trang sau →</Link>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
