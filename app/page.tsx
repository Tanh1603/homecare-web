import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Package,
  Sparkles,
  Star,
  Wrench,
} from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import {
  formatVnd,
  storefrontServerApi,
  type ProductItem,
  type ServiceCategoryItem,
  type ServiceItem,
} from "@/features/storefront/api/storefront.server";
import {
  formatDurationMinutes,
  formatServicePrice,
  resolveProductRating,
  resolveServiceImage,
  resolveServiceRating,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const auth = await getServerAuthContext().catch(() => null);

  const [categoriesRes, servicesRes, productsRes] = await Promise.allSettled([
    storefrontServerApi.listCategories(),
    storefrontServerApi.listServices({ size: 6 }),
    storefrontServerApi.listProducts({ size: 6 }),
  ]);

  const categories: ServiceCategoryItem[] =
    categoriesRes.status === "fulfilled" ? categoriesRes.value : [];
  const services: ServiceItem[] =
    servicesRes.status === "fulfilled" ? servicesRes.value : [];
  const products: ProductItem[] =
    productsRes.status === "fulfilled" ? productsRes.value : [];

  const servicesFailed = servicesRes.status === "rejected";
  const productsFailed = productsRes.status === "rejected";

  const categoryNameByCode = new Map(
    categories.map((cat) => [cat.code.trim().toUpperCase(), cat.name])
  );
  const categoryThumbByCode = new Map(
    categories
      .filter((cat) => Boolean(cat.thumbnailUrl || cat.iconUrl))
      .map((cat) => [cat.code.trim().toUpperCase(), cat.thumbnailUrl || cat.iconUrl || null])
  );

  // Pick a real photograph from catalog categories for the main Bento hero banner
  const heroPhotoUrl =
    categories.find((c) => Boolean(c.thumbnailUrl))?.thumbnailUrl ||
    services.find((s) => Boolean(s.thumbnailUrl))?.thumbnailUrl ||
    null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader
        authenticated={Boolean(auth)}
        email={auth?.email}
        roles={auth?.roles ?? []}
      />

      <main className="flex-1">
        {/* Shopee-style Bento 8/4 Hero Banner */}
        <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Main Hero Banner (8 cols) */}
            <div className="relative overflow-hidden rounded-xl border border-border bg-[#0C2B1A] lg:col-span-8">
              {heroPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={heroPhotoUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
              ) : null}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#071A10]/95 via-[#092415]/80 to-[#092415]/35"
              />
              <div className="relative flex h-full min-h-[240px] flex-col justify-between p-6 sm:min-h-[280px] sm:p-8">
                <div className="max-w-lg">
                  <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[34px] lg:leading-[1.18]">
                    Dịch vụ & thiết bị gia đình đáng tin cậy
                  </h1>
                  <p className="mt-2.5 text-sm text-white/85 sm:text-base">
                    Đặt lịch kỹ thuật viên tại nhà minh bạch giá, bảo hành rõ ràng và mua sắm linh kiện chính xác cho ngôi nhà của bạn.
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Button
                    asChild
                    className="h-11 bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D]"
                  >
                    <Link href="/services">
                      <CalendarCheck className="size-4" aria-hidden="true" />
                      Đặt lịch dịch vụ
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-11 border-white/35 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/20 hover:text-white"
                  >
                    <Link href="/products">
                      <Package className="size-4" aria-hidden="true" />
                      Xem thiết bị & linh kiện
                    </Link>
                  </Button>
                </div>
              </div>
            </div>

            {/* 2 Stacked Side Banners (4 cols) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
              <Link
                href="/ai"
                className="group flex flex-col justify-between rounded-xl border border-border bg-[#0F3D24] p-5 text-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm"
              >
                <div>
                  <div className="inline-flex size-9 items-center justify-center rounded-lg bg-white/15 text-emerald-200">
                    <Sparkles className="size-5" aria-hidden="true" />
                  </div>
                  <h2 className="mt-3 text-base font-bold leading-snug">
                    AI Tư vấn chẩn đoán sự cố
                  </h2>
                  <p className="mt-1 text-xs text-white/80">
                    Gửi ảnh hoặc mô tả tình trạng thiết bị để nhận gợi ý dịch vụ và linh kiện phù hợp.
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 group-hover:underline">
                  Hỏi AI ngay
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/products?installable=true"
                className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm"
              >
                <div>
                  <div className="inline-flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Wrench className="size-5" aria-hidden="true" />
                  </div>
                  <h2 className="mt-3 text-base font-bold leading-snug text-foreground">
                    Mua thiết bị kèm lắp đặt
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Chọn gói lắp đặt đồng bộ ngay trong giỏ hàng, thanh toán linh hoạt COD / VNPay.
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary-text group-hover:underline">
                  Xem sản phẩm hỗ trợ lắp đặt
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>
        </section>

        {/* Shopee-style Service Categories Grid */}
        {categories.length > 0 ? (
          <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                  Danh mục dịch vụ
                </h2>
                <Link
                  href="/services"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
                >
                  Xem tất cả
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-3 divide-x divide-y divide-border-subtle sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {categories.slice(0, 16).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/services?category=${encodeURIComponent(cat.code || cat.name)}`}
                    className="group flex flex-col items-center gap-2.5 p-3.5 text-center transition-colors hover:bg-surface-secondary"
                  >
                    <MediaFrame
                      src={cat.thumbnailUrl || cat.iconUrl}
                      alt={cat.name}
                      aspect="1/1"
                      fit="cover"
                      kind="service"
                      className="size-14 rounded-xl border border-border/80 transition-transform duration-200 group-hover:scale-105"
                    />
                    <span className="line-clamp-2 text-xs font-medium leading-snug text-foreground group-hover:text-primary-text">
                      {cat.name}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Featured Services */}
        <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Wrench className="size-5 text-primary-text" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Dịch vụ nổi bật
              </h2>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
            >
              Xem tất cả
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {servicesFailed ? (
            <div className="rounded-xl border border-destructive/40 bg-surface p-8 text-center text-sm text-destructive-text">
              Không thể tải danh sách dịch vụ. Vui lòng tải lại trang sau ít phút.
            </div>
          ) : services.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Chưa có dịch vụ nào khả dụng.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                    <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary" className="text-xs font-medium">
                            {svc.categoryName ||
                              categoryNameByCode.get(catKey) ||
                              resolveServiceCategoryName(svc.category)}
                          </Badge>
                          {ratingInfo ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground tabular-nums">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                              {ratingInfo.rating.toFixed(1)}
                              <span className="font-normal text-muted-foreground">
                                ({ratingInfo.count})
                              </span>
                            </span>
                          ) : null}
                        </div>
                        <h3 className="mt-3 line-clamp-2 text-base font-semibold text-foreground group-hover:text-primary-text">
                          {svc.name}
                        </h3>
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
                      <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                        <span className="text-base font-bold text-primary-text tabular-nums">
                          {formatServicePrice(svc)}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground group-hover:text-primary-text">
                          Chi tiết →
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Featured Products */}
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Package className="size-5 text-primary-text" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Thiết bị & linh kiện
              </h2>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
            >
              Xem tất cả
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {productsFailed ? (
            <div className="rounded-xl border border-destructive/40 bg-surface p-8 text-center text-sm text-destructive-text">
              Không thể tải danh sách sản phẩm. Vui lòng tải lại trang sau ít phút.
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Chưa có sản phẩm nào khả dụng.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                    <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="outline" className="text-xs font-medium">
                            {prod.brand}
                          </Badge>
                          {prod.installable ? (
                            <Badge className="bg-accent text-accent-foreground text-xs hover:bg-accent">
                              Hỗ trợ lắp đặt
                            </Badge>
                          ) : null}
                        </div>
                        <h3 className="mt-3 line-clamp-2 text-base font-semibold text-foreground group-hover:text-primary-text">
                          {prod.name}
                        </h3>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="truncate">{prod.merchantName || ""}</span>
                          {ratingInfo ? (
                            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-foreground tabular-nums">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                              {ratingInfo.rating.toFixed(1)}
                              <span className="font-normal text-muted-foreground">
                                ({ratingInfo.count})
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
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
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
