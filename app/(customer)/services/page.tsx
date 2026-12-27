import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, Search, Star, X } from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { VIETNAM_PROVINCES } from "@/shared/lib/provinces";
import { getServerAuthContext } from "@/shared/auth/guards";
import { storefrontServerApi } from "@/features/storefront/api/storefront.server";
import {
  formatDurationMinutes,
  formatServicePrice,
  resolveServiceImage,
  resolveServiceRating,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { ServiceFilterSidebar } from "@/features/storefront/components/catalog-filter-sidebar";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
} from "@/shared/ui/pagination";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export default async function ServicesCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    provinceCode?: string;
    wardCode?: string;
    priceType?: string;
    minPrice?: string;
    maxPrice?: string;
    minRating?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const { q, category, provinceCode, wardCode, priceType, minPrice, maxPrice, minRating, sort } = sp;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const auth = await getServerAuthContext().catch(() => null);
  const [categoriesRes, provincesRes, servicesRes] = await Promise.allSettled([
    storefrontServerApi.listCategories(),
    storefrontServerApi.listProvinces(),
    storefrontServerApi.listServicesPage({
      q,
      category,
      provinceCode,
      wardCode,
      priceType,
      minPrice,
      maxPrice,
      minRating,
      sort,
      size: PAGE_SIZE,
      page,
    }),
  ]);

  const categories = categoriesRes.status === "fulfilled" ? categoriesRes.value : [];
  const apiProvinces = provincesRes.status === "fulfilled" ? provincesRes.value : [];
  const provinces =
    apiProvinces.length > 0
      ? apiProvinces
      : VIETNAM_PROVINCES.map((p) => ({ officialCode: p.code, name: p.name }));
  const servicePage =
    servicesRes.status === "fulfilled"
      ? servicesRes.value
      : { items: [], page, totalPages: 1, totalItems: 0 };
  const rawServices = servicePage.items;
  const totalPages = servicePage.totalPages;
  const loadFailed = servicesRes.status === "rejected";

  const services = [...rawServices].sort((a, b) => {
    if (sort === "price_asc") return (a.basePrice ?? Number.MAX_SAFE_INTEGER) - (b.basePrice ?? Number.MAX_SAFE_INTEGER);
    if (sort === "price_desc") return (b.basePrice ?? 0) - (a.basePrice ?? 0);
    if (sort === "rating") return (resolveServiceRating(b)?.rating ?? 0) - (resolveServiceRating(a)?.rating ?? 0);
    return 0;
  });

  const categoryNameByCode = new Map(
    categories.map((cat) => [cat.code.trim().toUpperCase(), cat.name])
  );
  const categoryThumbByCode = new Map(
    categories
      .filter((cat) => Boolean(cat.thumbnailUrl || cat.iconUrl))
      .map((cat) => [cat.code.trim().toUpperCase(), cat.thumbnailUrl || cat.iconUrl || null])
  );

  function buildUrl(overrides: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const merged = {
      q,
      category,
      provinceCode,
      wardCode,
      priceType,
      minPrice,
      maxPrice,
      minRating,
      sort,
      page: page > 1 ? String(page) : undefined,
      ...overrides,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/services?${qs}` : "/services";
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dịch vụ gia đình</h1>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Hiển thị {services.length} dịch vụ
            </p>
          </div>

          <form
            action="/services"
            method="get"
            className="flex w-full items-center gap-2 sm:max-w-sm"
          >
            {category ? <input type="hidden" name="category" value={category} /> : null}
            {provinceCode ? <input type="hidden" name="provinceCode" value={provinceCode} /> : null}
            {wardCode ? <input type="hidden" name="wardCode" value={wardCode} /> : null}
            {priceType ? <input type="hidden" name="priceType" value={priceType} /> : null}
            {minPrice ? <input type="hidden" name="minPrice" value={minPrice} /> : null}
            {maxPrice ? <input type="hidden" name="maxPrice" value={maxPrice} /> : null}
            {minRating ? <input type="hidden" name="minRating" value={minRating} /> : null}
            {sort ? <input type="hidden" name="sort" value={sort} /> : null}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Tìm dịch vụ sửa chữa, vệ sinh..."
                aria-label="Tìm dịch vụ"
                className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm" className="h-9 shrink-0">
              Tìm
            </Button>
            {q ? (
              <Link
                href={buildUrl({ q: undefined, page: undefined })}
                aria-label="Xóa từ khóa tìm kiếm"
                className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </form>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Filter Sidebar */}
          <div className="lg:col-span-3">
            <ServiceFilterSidebar
              key={`${category ?? ""}|${provinceCode ?? ""}|${wardCode ?? ""}|${priceType ?? ""}|${minPrice ?? ""}|${maxPrice ?? ""}|${minRating ?? ""}`}
              categories={categories}
              provinces={provinces}
              current={{
                q,
                category,
                provinceCode,
                wardCode,
                priceType,
                minPrice,
                maxPrice,
                minRating,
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
                Không thể tải danh sách dịch vụ. Vui lòng thử lại sau.
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
                <p className="text-sm text-muted-foreground">
                  Không tìm thấy dịch vụ phù hợp với bộ lọc hiện tại.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href="/services">Xóa toàn bộ bộ lọc</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {services.map((svc) => {
                    const catKey = svc.category.trim().toUpperCase();
                    const imgSrc = resolveServiceImage(svc, categoryThumbByCode.get(catKey));
                    const ratingInfo = resolveServiceRating(svc);
                    const duration = formatDurationMinutes(svc.estimatedDurationMinutes);
                    return (
                      <Link
                        key={svc.id}
                        href={`/services/${svc.id}`}
                        className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm"
                      >
                        <MediaFrame
                          src={imgSrc}
                          alt={svc.name}
                          aspect="16/10"
                          fit="cover"
                          kind="service"
                          imgClassName="group-hover:scale-[1.03]"
                        />
                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="secondary" className="text-xs">
                                {svc.categoryName ||
                                  categoryNameByCode.get(catKey) ||
                                  resolveServiceCategoryName(svc.category)}
                              </Badge>
                              {ratingInfo ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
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
                            <h2 className="mt-2.5 line-clamp-2 text-sm font-semibold group-hover:text-primary-text sm:text-base">
                              {svc.name}
                            </h2>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                              {svc.providerName ? <span>{svc.providerName}</span> : null}
                              {duration ? (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="size-3" aria-hidden="true" />
                                  {duration}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="mt-3.5 flex items-center justify-between border-t border-border-subtle pt-3">
                            <span className="text-base font-bold text-primary-text tabular-nums">
                              {formatServicePrice(svc)}
                            </span>
                            <span className="text-xs font-medium text-muted-foreground group-hover:text-primary-text">
                              Đặt lịch →
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {totalPages > 1 ? (
                  <Pagination className="mt-8">
                    <PaginationContent>
                      <PaginationItem>
                        {page <= 1 ? (
                          <span
                            aria-disabled="true"
                            aria-label="Trang trước"
                            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-muted-foreground/50 select-none"
                          >
                            <ChevronLeft className="size-4" aria-hidden="true" />
                            <span className="hidden sm:inline">Trước</span>
                          </span>
                        ) : (
                          <PaginationPrevious asChild>
                            <Link
                              href={buildUrl({
                                page: page - 1 > 1 ? String(page - 1) : undefined,
                              })}
                            >
                              <ChevronLeft className="size-4" aria-hidden="true" />
                              <span className="hidden sm:inline">Trước</span>
                            </Link>
                          </PaginationPrevious>
                        )}
                      </PaginationItem>

                      {getPaginationRange(page, totalPages).map((entry, idx) =>
                        entry === "ellipsis" ? (
                          <PaginationItem key={`ellipsis-${idx}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={entry}>
                            <PaginationLink asChild isActive={entry === page}>
                              <Link
                                href={buildUrl({
                                  page: entry > 1 ? String(entry) : undefined,
                                })}
                              >
                                {entry}
                              </Link>
                            </PaginationLink>
                          </PaginationItem>
                        )
                      )}

                      <PaginationItem>
                        {page >= totalPages ? (
                          <span
                            aria-disabled="true"
                            aria-label="Trang sau"
                            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-muted-foreground/50 select-none"
                          >
                            <span className="hidden sm:inline">Sau</span>
                            <ChevronRight className="size-4" aria-hidden="true" />
                          </span>
                        ) : (
                          <PaginationNext asChild>
                            <Link href={buildUrl({ page: String(page + 1) })}>
                              <span className="hidden sm:inline">Sau</span>
                              <ChevronRight className="size-4" aria-hidden="true" />
                            </Link>
                          </PaginationNext>
                        )}
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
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
