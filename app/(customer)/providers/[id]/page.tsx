import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Mail, MapPin, Phone, ShieldCheck, Star, Wrench } from "lucide-react";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { getServerAuthContext } from "@/shared/auth/guards";
import { storefrontServerApi } from "@/features/storefront/api/storefront.server";
import {
  formatDurationMinutes,
  formatServicePrice,
  isProviderVerified,
  resolveProviderRating,
  resolveServiceImage,
} from "@/features/storefront/lib/catalog-format";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { Badge } from "@/shared/ui/badge";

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

  const [reviews, services, categories] = await Promise.all([
    storefrontServerApi.listProviderReviews(provider.id).catch(() => []),
    storefrontServerApi.listServices({ providerId: provider.id, size: 12 }).catch(() => []),
    storefrontServerApi.listCategories().catch(() => []),
  ]);

  const categoryNameByCode = new Map(
    categories.map((cat) => [cat.code.trim().toUpperCase(), cat.name])
  );
  const categoryThumbByCode = new Map(
    categories
      .filter((cat) => Boolean(cat.thumbnailUrl || cat.iconUrl))
      .map((cat) => [cat.code.trim().toUpperCase(), cat.thumbnailUrl || cat.iconUrl || null])
  );

  const verified = isProviderVerified(provider);
  const ratingInfo = resolveProviderRating(provider);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại dịch vụ
        </Link>

        {/* Provider Header Card */}
        <div className="mt-5 overflow-hidden rounded-xl border border-border bg-surface">
          {provider.coverUrl ? (
            <MediaFrame
              src={provider.coverUrl}
              alt={provider.displayName || provider.name || "Đối tác HomeCare"}
              aspect="16/9"
              fit="cover"
              kind="provider"
              className="max-h-56 w-full"
            />
          ) : null}

          <div className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <MediaFrame
                  src={provider.logoUrl}
                  alt={provider.displayName || provider.name || "Logo đối tác"}
                  aspect="1/1"
                  fit="cover"
                  kind="provider"
                  className="size-16 shrink-0 rounded-full border border-border"
                />
                <div>
                  <h1 className="text-2xl font-bold">{provider.displayName || provider.name}</h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {provider.city ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {provider.city}
                      </span>
                    ) : null}
                    {ratingInfo ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground tabular-nums">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {ratingInfo.rating.toFixed(1)} ({ratingInfo.count} đánh giá)
                      </span>
                    ) : (
                      <span>Chưa có đánh giá</span>
                    )}
                    {provider.publicPhone ? (
                      <a
                        href={`tel:${provider.publicPhone}`}
                        className="inline-flex items-center gap-1 text-primary-text hover:underline"
                      >
                        <Phone className="size-3.5" aria-hidden="true" />
                        {provider.publicPhone}
                      </a>
                    ) : null}
                    {provider.publicEmail ? (
                      <a
                        href={`mailto:${provider.publicEmail}`}
                        className="inline-flex items-center gap-1 text-primary-text hover:underline"
                      >
                        <Mail className="size-3.5" aria-hidden="true" />
                        {provider.publicEmail}
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              {verified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-3 py-1 text-xs font-medium text-success">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Đối tác đã xác minh
                </span>
              ) : null}
            </div>

            {provider.shortIntro || provider.detailedDescription || provider.description ? (
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {provider.detailedDescription || provider.shortIntro || provider.description}
              </p>
            ) : null}
          </div>
        </div>

        {/* Provider Services */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Wrench className="size-5 text-primary-text" aria-hidden="true" />
              Dịch vụ đang cung cấp ({services.length})
            </h2>
          </div>

          {services.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">
              Đối tác hiện chưa công khai gói dịch vụ nào.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((svc) => {
                const catKey = svc.category.trim().toUpperCase();
                const imgSrc = resolveServiceImage(svc, categoryThumbByCode.get(catKey));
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
                        <Badge variant="secondary" className="text-xs">
                          {svc.categoryName ||
                            categoryNameByCode.get(catKey) ||
                            resolveServiceCategoryName(svc.category)}
                        </Badge>
                        <h3 className="mt-2.5 line-clamp-2 text-sm font-semibold group-hover:text-primary-text">
                          {svc.name}
                        </h3>
                        {duration ? (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="size-3" aria-hidden="true" />
                            {duration}
                          </p>
                        ) : null}
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5">
                        <span className="text-sm font-bold text-primary-text tabular-nums">
                          {formatServicePrice(svc)}
                        </span>
                        <span className="text-xs text-muted-foreground group-hover:text-primary-text">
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

        {/* Provider Reviews */}
        <section className="mt-8 rounded-xl border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold">Đánh giá dịch vụ ({reviews.length})</h2>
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
                    <p className="mt-1.5 text-sm text-muted-foreground">{rev.comment}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
