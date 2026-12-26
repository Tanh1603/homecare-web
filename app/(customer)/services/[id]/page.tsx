import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck, ShieldCheck, Star } from "lucide-react";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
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

  const [provider, reviews] = await Promise.all([
    storefrontServerApi.getProvider(service.providerId).catch(() => null),
    storefrontServerApi.listProviderReviews(service.providerId).catch(() => []),
  ]);

  const bookHref = auth
    ? `/bookings?serviceId=${encodeURIComponent(service.id)}`
    : `/login?next=${encodeURIComponent(`/services/${service.id}`)}`;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/services" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Quay lại danh sách dịch vụ
        </Link>

        <div className="mt-5 grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-2">
            <Badge variant="secondary">{service.categoryName || service.category}</Badge>
            <h1 className="mt-3 text-2xl font-bold tracking-tight">{service.name}</h1>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {service.description || "Dịch vụ chuyên nghiệp thực hiện bởi kỹ thuật viên đã xác minh."}
            </p>

            {provider ? (
              <div className="mt-6 flex items-center justify-between rounded-lg border border-border-subtle bg-surface-secondary p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Nhà cung cấp</p>
                  <Link href={`/providers/${provider.id}`} className="text-sm font-semibold hover:text-primary">
                    {provider.displayName || provider.name || "Đối tác HomeCare"}
                  </Link>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                  <ShieldCheck className="size-4" />
                  Đã xác minh
                </span>
              </div>
            ) : null}

            <div className="mt-8">
              <h2 className="text-base font-semibold">Đánh giá khách hàng</h2>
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
          </div>

          <aside className="h-fit rounded-xl border border-border bg-surface p-6">
            <p className="text-xs text-muted-foreground">Giá tham khảo</p>
            <p className="mt-1 text-2xl font-bold text-primary">
              {service.pricingMode === "QUOTE_REQUIRED" ? "Báo giá khảo sát" : formatVnd(service.basePrice)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Không bắt buộc tạo hồ sơ thiết bị trước khi đặt lịch.
            </p>
            <Button asChild className="mt-5 w-full gap-2">
              <Link href={bookHref}>
                <CalendarCheck className="size-4" />
                {auth ? "Đặt lịch dịch vụ" : "Đăng nhập để đặt lịch"}
              </Link>
            </Button>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
