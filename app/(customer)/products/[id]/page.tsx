import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PackageCheck, RotateCcw, ShieldCheck, Star } from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import {
  formatDeviceEligibility,
  formatProductCategory,
  formatProductType,
  formatWarrantyStartTrigger,
  resolveProductRating,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { ProductPurchaseActions } from "@/features/storefront/components/product-purchase-actions";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [auth, product, reviews, categories] = await Promise.all([
    getServerAuthContext().catch(() => null),
    storefrontServerApi.getProduct(id).catch(() => null),
    storefrontServerApi.listProductReviews(id).catch(() => []),
    storefrontServerApi.listCategories().catch(() => []),
  ]);
  if (!product) notFound();

  const targetInstallCat = product.defaultInstallCategory?.trim().toUpperCase();
  const rawAffiliatedServices =
    product.installable && product.merchantId && targetInstallCat
      ? await storefrontServerApi
          .listAffiliatedServices(product.merchantId, targetInstallCat)
          .catch(() => [])
      : [];
  const affiliatedServices = targetInstallCat
    ? rawAffiliatedServices.filter(
        (s) => (s.category ?? "").trim().toUpperCase() === targetInstallCat
      )
    : [];

  const installCategoryName = product.defaultInstallCategory
    ? (categories.find(
        (c) =>
          c.code.trim().toUpperCase() ===
          product.defaultInstallCategory!.trim().toUpperCase()
      )?.name ?? resolveServiceCategoryName(product.defaultInstallCategory))
    : null;

  const productTypeLabel = formatProductType(product.productType);
  const warrantyTriggerLabel = formatWarrantyStartTrigger(product.warrantyStartTrigger);
  const eligibilityLabel = formatDeviceEligibility(product.deviceEligibility);
  const ratingInfo = resolveProductRating(product);

  const specs: Array<{ label: string; value: string }> = [
    { label: "Thương hiệu", value: product.brand },
    { label: "Mã SKU", value: product.sku },
    ...(product.model ? [{ label: "Model", value: product.model }] : []),
    ...(productTypeLabel ? [{ label: "Loại sản phẩm", value: productTypeLabel }] : []),
    ...(product.warrantyMonths != null
      ? [
          {
            label: "Bảo hành",
            value: product.warrantyMonths > 0 ? `${product.warrantyMonths} tháng` : "Không áp dụng",
          },
        ]
      : []),
    ...(warrantyTriggerLabel ? [{ label: "Bắt đầu bảo hành", value: warrantyTriggerLabel }] : []),
    ...(product.returnWindowDays != null && product.returnWindowDays > 0
      ? [{ label: "Đổi trả trong", value: `${product.returnWindowDays} ngày` }]
      : []),
    ...(eligibilityLabel ? [{ label: "Tương thích thiết bị", value: eligibilityLabel }] : []),
    ...(product.installable
      ? [
          {
            label: "Dịch vụ lắp đặt",
            value: installCategoryName
              ? `Hỗ trợ (${installCategoryName})`
              : "Có hỗ trợ lắp đặt tại nhà",
          },
        ]
      : []),
    ...(product.merchantName ? [{ label: "Nhà bán", value: product.merchantName }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại danh sách sản phẩm
        </Link>

        <div className="mt-5 grid gap-6 lg:grid-cols-12 items-start">
          {/* Left column (65%) */}
          <div className="space-y-6 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="bg-muted/20 p-4 sm:p-6">
                <MediaFrame
                  src={product.imageUrl}
                  alt={product.name}
                  aspect="16/9"
                  fit="contain"
                  kind="product"
                  priority
                  className="rounded-lg bg-background"
                />
              </div>

              <div className="border-t border-border p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{product.brand}</Badge>
                  <Badge variant="secondary">{formatProductCategory(product.category)}</Badge>
                  {product.installable ? (
                    <Badge className="bg-accent text-accent-foreground hover:bg-accent">
                      Hỗ trợ lắp đặt
                    </Badge>
                  ) : null}
                  {ratingInfo ? (
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-foreground tabular-nums">
                      <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {ratingInfo.rating.toFixed(1)}
                      <span className="text-xs font-normal text-muted-foreground">
                        ({ratingInfo.count} đánh giá)
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Chưa có đánh giá</span>
                  )}
                </div>

                <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  {product.name}
                </h1>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  SKU: {product.sku}
                  {product.model ? ` · Model: ${product.model}` : ""}
                </p>

                <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {product.description || "Chưa có mô tả chi tiết cho sản phẩm này."}
                </p>

                {/* Specs table */}
                <div className="mt-6 border-t border-border pt-6">
                  <h2 className="text-base font-semibold">Thông số & chính sách</h2>
                  <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {specs.map((spec) => (
                      <div
                        key={spec.label}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle px-3.5 py-2.5 text-sm"
                      >
                        <dt className="text-muted-foreground">{spec.label}</dt>
                        <dd className="font-medium text-foreground text-right">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </div>

            {/* Product reviews */}
            <div className="rounded-xl border border-border bg-surface p-6">
              <h2 className="text-lg font-semibold">Đánh giá sản phẩm</h2>
              {reviews.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Chưa có đánh giá công khai.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="rounded-lg border border-border-subtle p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {rev.authorName || "Khách hàng"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                          <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                          {rev.rating}/5
                        </span>
                      </div>
                      {rev.comment ? (
                        <p className="mt-2 text-sm text-muted-foreground">{rev.comment}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right sticky purchase sidebar (35%) */}
          <aside className="lg:sticky lg:top-20 lg:col-span-4">
            <div className="rounded-xl border border-border bg-surface p-6">
              <p className="text-2xl font-bold text-primary-text sm:text-3xl tabular-nums">
                {formatVnd(product.unitPrice)}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {product.availableQty > 0
                  ? `Còn ${product.availableQty} sản phẩm trong kho`
                  : "Tạm hết hàng"}
              </p>

              {product.merchantName ? (
                <div className="mt-4 rounded-lg bg-surface-secondary px-3.5 py-2.5 text-xs text-muted-foreground">
                  Nhà bán:{" "}
                  <span className="font-semibold text-foreground">{product.merchantName}</span>
                </div>
              ) : null}

              <ProductPurchaseActions
                productId={product.id}
                productName={product.name}
                authenticated={Boolean(auth)}
                returnPath={`/products/${product.id}`}
                availableQty={product.availableQty}
                installable={Boolean(product.installable)}
                affiliatedServices={affiliatedServices}
              />

              <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
                {product.warrantyMonths != null && product.warrantyMonths > 0 ? (
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
                    <span>Bảo hành điện tử {product.warrantyMonths} tháng</span>
                  </li>
                ) : null}
                {product.returnWindowDays != null && product.returnWindowDays > 0 ? (
                  <li className="flex items-center gap-2">
                    <RotateCcw className="size-4 shrink-0 text-primary-text" aria-hidden="true" />
                    <span>Hỗ trợ đổi trả trong {product.returnWindowDays} ngày</span>
                  </li>
                ) : null}
                <li className="flex items-center gap-2">
                  <PackageCheck className="size-4 shrink-0 text-primary-text" aria-hidden="true" />
                  <span>Không bắt buộc có hồ sơ thiết bị để mua sản phẩm</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
