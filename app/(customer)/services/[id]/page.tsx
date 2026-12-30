import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import {
  formatCompatibilityMode,
  formatDeviceType,
  formatDurationMinutes,
  formatInspectionFeePolicy,
  formatServicePrice,
  isProviderVerified,
  isQuoteService,
  resolveServiceImage,
  resolveServiceRating,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getServerAuthContext().catch(() => null);
  const service = await storefrontServerApi.getService(id).catch(() => null);
  if (!service) notFound();

  const [provider, reviews, categories] = await Promise.all([
    storefrontServerApi.getProvider(service.providerId).catch(() => null),
    storefrontServerApi.listProviderReviews(service.providerId).catch(() => []),
    storefrontServerApi.listCategories().catch(() => []),
  ]);

  const bookHref = auth
    ? `/bookings?serviceId=${encodeURIComponent(service.id)}`
    : `/login?next=${encodeURIComponent(`/services/${service.id}`)}`;

  const categoryMatch = categories.find(
    (c) => c.code.trim().toUpperCase() === service.category.trim().toUpperCase()
  );
  const heroImage = resolveServiceImage(
    service,
    categoryMatch?.thumbnailUrl || categoryMatch?.iconUrl || null
  );
  const galleryUrls = (service.galleryMedia ?? [])
    .map((m) => m.url)
    .filter((u): u is string => Boolean(u && u !== heroImage));
  const ratingInfo = resolveServiceRating(service);
  const duration = formatDurationMinutes(service.estimatedDurationMinutes);
  const inspectionPolicy = formatInspectionFeePolicy(service.inspectionFeePolicy);
  const compatibilityLabel = formatCompatibilityMode(service.compatibilityMode);
  const supportedDeviceTypes = (service.deviceCompatibility?.deviceTypes ?? [])
    .map((t) => formatDeviceType(t) ?? t)
    .filter(Boolean);
  const supportedBrands = (service.deviceCompatibility?.brands ?? []).filter(Boolean);
  const verified = isProviderVerified(provider);
  const quoteRequired = isQuoteService(service);

  const coverageLabels = (service.coverageAreas ?? [])
    .map((area) => [area.wardName, area.provinceName].filter(Boolean).join(", "))
    .filter(Boolean);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại danh sách dịch vụ
        </Link>

        <div className="mt-5 grid gap-6 lg:grid-cols-12 items-start">
          {/* Left column (65%) */}
          <div className="space-y-6 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <MediaFrame
                src={heroImage}
                alt={service.name}
                aspect="16/9"
                fit="cover"
                kind="service"
                priority
              />
              {galleryUrls.length > 0 ? (
                <div className="grid grid-cols-4 gap-2 border-t border-border p-3">
                  {galleryUrls.slice(0, 4).map((url, idx) => (
                    <MediaFrame
                      key={url}
                      src={url}
                      alt={`${service.name} — ảnh ${idx + 2}`}
                      aspect="4/3"
                      fit="cover"
                      kind="service"
                      className="rounded-lg border border-border"
                    />
                  ))}
                </div>
              ) : null}

              <div className="p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">
                    {service.categoryName ||
                      categoryMatch?.name ||
                      resolveServiceCategoryName(service.category)}
                  </Badge>
                  <Badge variant="outline">
                    {quoteRequired ? "Báo giá khảo sát" : "Giá cố định"}
                  </Badge>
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
                  {service.name}
                </h1>

                {service.shortDescription ? (
                  <p className="mt-2 text-base text-foreground/90">
                    {service.shortDescription}
                  </p>
                ) : null}

                {service.description ? (
                  <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                    {service.description}
                  </p>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Chưa có mô tả chi tiết cho dịch vụ này.
                  </p>
                )}

                {/* Scope: Included / Excluded / Preparation */}
                {service.includedWork || service.excludedWork || service.preparationNotes ? (
                  <div className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
                    {service.includedWork ? (
                      <div className="rounded-lg bg-surface-secondary p-4">
                        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                          <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                          Công việc bao gồm
                        </h2>
                        <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                          {service.includedWork}
                        </p>
                      </div>
                    ) : null}
                    {service.excludedWork ? (
                      <div className="rounded-lg bg-surface-secondary p-4">
                        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                          <XCircle className="size-4 text-destructive-text" aria-hidden="true" />
                          Không bao gồm
                        </h2>
                        <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                          {service.excludedWork}
                        </p>
                      </div>
                    ) : null}
                    {service.preparationNotes ? (
                      <div className="rounded-lg bg-surface-secondary p-4 sm:col-span-2">
                        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                          <ClipboardList className="size-4 text-primary-text" aria-hidden="true" />
                          Chuẩn bị trước khi thi công
                        </h2>
                        <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                          {service.preparationNotes}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Attribute details */}
                {service.attributeDetails && service.attributeDetails.length > 0 ? (
                  <div className="mt-6 border-t border-border pt-6">
                    <h2 className="text-base font-semibold">Thông số dịch vụ</h2>
                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {service.attributeDetails.map((attr, i) => (
                        <div
                          key={attr.key ?? i}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle px-3.5 py-2.5 text-sm"
                        >
                          <dt className="text-muted-foreground">{attr.label || attr.key}</dt>
                          <dd className="font-medium text-foreground">
                            {String(attr.value ?? "—")}
                            {attr.unit ? ` ${attr.unit}` : ""}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}

                {/* Device compatibility */}
                {compatibilityLabel ||
                supportedDeviceTypes.length > 0 ||
                supportedBrands.length > 0 ? (
                  <div className="mt-6 border-t border-border pt-6">
                    <h2 className="text-base font-semibold">Tương thích thiết bị</h2>
                    {compatibilityLabel ? (
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        {compatibilityLabel}
                      </p>
                    ) : null}
                    {supportedDeviceTypes.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {supportedDeviceTypes.map((dt) => (
                          <Badge key={dt} variant="secondary" className="text-xs font-normal">
                            {dt}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                    {supportedBrands.length > 0 ? (
                      <p className="mt-2.5 text-xs text-muted-foreground">
                        Hãng hỗ trợ:{" "}
                        <span className="font-medium text-foreground">
                          {supportedBrands.join(", ")}
                        </span>
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Coverage areas */}
                {coverageLabels.length > 0 ? (
                  <div className="mt-6 border-t border-border pt-6">
                    <h2 className="flex items-center gap-1.5 text-base font-semibold">
                      <MapPin className="size-4 text-primary-text" aria-hidden="true" />
                      Khu vực phục vụ
                    </h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {coverageLabels.map((area) => (
                        <Badge key={area} variant="secondary" className="text-xs font-normal">
                          {area}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Provider card */}
            {provider ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-5">
                <div className="flex items-center gap-3.5">
                  <MediaFrame
                    src={provider.logoUrl}
                    alt={provider.displayName || provider.name || "Nhà cung cấp"}
                    aspect="1/1"
                    fit="cover"
                    kind="provider"
                    className="size-12 shrink-0 rounded-full border border-border"
                  />
                  <div>
                    <p className="text-xs text-muted-foreground">Nhà cung cấp dịch vụ</p>
                    <Link
                      href={`/providers/${provider.id}`}
                      className="text-base font-semibold hover:text-primary-text"
                    >
                      {provider.displayName || provider.name || "Đối tác HomeCare"}
                    </Link>
                    {provider.city ? (
                      <p className="text-xs text-muted-foreground">{provider.city}</p>
                    ) : null}
                  </div>
                </div>
                {verified ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-3 py-1 text-xs font-medium text-success">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    Đối tác đã xác minh
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Reviews */}
            <div className="rounded-xl border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Đánh giá nhà cung cấp</h2>
                <span className="text-xs text-muted-foreground">
                  Tổng hợp đánh giá công khai từ khách hàng đã sử dụng dịch vụ của đối tác
                </span>
              </div>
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

          {/* Right sticky booking sidebar (35%) */}
          <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
            <div className="rounded-xl border border-border bg-surface p-6">
              <p className="text-xs font-medium text-muted-foreground">
                {quoteRequired ? "Hình thức báo giá" : "Giá dịch vụ"}
              </p>
              <p className="mt-1 text-2xl font-bold text-primary-text sm:text-3xl tabular-nums">
                {formatServicePrice(service)}
              </p>

              <dl className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
                {duration ? (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <Clock className="size-4" aria-hidden="true" />
                      Thời gian dự kiến
                    </dt>
                    <dd className="font-medium text-foreground">{duration}</dd>
                  </div>
                ) : null}

                {service.inspectionFee != null && service.inspectionFee > 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Phí khảo sát</dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {formatVnd(service.inspectionFee)}
                    </dd>
                  </div>
                ) : null}

                {inspectionPolicy ? (
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">Chính sách phí khảo sát</dt>
                    <dd className="text-xs font-medium text-foreground">{inspectionPolicy}</dd>
                  </div>
                ) : null}

                {service.workmanshipDurationDays != null && service.workmanshipDurationDays > 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <ShieldCheck className="size-4" aria-hidden="true" />
                      Bảo hành thi công
                    </dt>
                    <dd className="font-medium text-foreground">
                      {service.workmanshipDurationDays} ngày
                    </dd>
                  </div>
                ) : null}
              </dl>

              <p className="mt-4 text-xs text-muted-foreground">
                Không bắt buộc tạo hồ sơ thiết bị trước khi đặt lịch.
              </p>

              <div className="mt-5 flex flex-col gap-2.5">
                <Button asChild className="h-12 w-full gap-2 text-sm font-semibold">
                  <Link href={bookHref}>
                    <CalendarCheck className="size-4" aria-hidden="true" />
                    {auth ? "Đặt lịch dịch vụ" : "Đăng nhập để đặt lịch"}
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 w-full gap-2 text-sm">
                  <Link href="/ai">
                    <Sparkles className="size-4" aria-hidden="true" />
                    Hỏi AI Tư vấn sự cố
                  </Link>
                </Button>
              </div>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
