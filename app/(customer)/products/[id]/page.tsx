import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { AddToCartButton } from "@/features/storefront/components/add-to-cart-button";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getServerAuthContext().catch(() => null);
  const product = await storefrontServerApi.getProduct(id).catch(() => null);
  if (!product) notFound();

  const reviews = await storefrontServerApi.listProductReviews(product.id).catch(() => []);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/products" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Quay lại danh sách sản phẩm
        </Link>

        <div className="mt-5 grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{product.brand}</Badge>
              <Badge variant="secondary">{product.category}</Badge>
              {product.installable ? (
                <Badge className="bg-accent text-accent-foreground hover:bg-accent">Hỗ trợ lắp đặt</Badge>
              ) : null}
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight">{product.name}</h1>
            <p className="mt-1 text-xs text-muted-foreground">SKU: {product.sku}</p>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {product.description || "Sản phẩm chính hãng phân phối trên nền tảng HomeCare."}
            </p>

            <div className="mt-8">
              <h2 className="text-base font-semibold">Đánh giá sản phẩm</h2>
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
            <p className="text-2xl font-bold text-primary">{formatVnd(product.unitPrice)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {product.availableQty > 0 ? `Còn ${product.availableQty} sản phẩm` : "Tạm hết hàng"}
            </p>
            {product.merchantName ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Nhà bán: <span className="font-medium text-foreground">{product.merchantName}</span>
              </p>
            ) : null}
            <AddToCartButton
              productId={product.id}
              authenticated={Boolean(auth)}
              returnPath={`/products/${product.id}`}
              disabled={product.availableQty <= 0}
              className="mt-5 w-full gap-2"
            />
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
