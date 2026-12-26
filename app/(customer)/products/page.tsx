import Link from "next/link";
import { Search } from "lucide-react";
import { getServerAuthContext } from "@/shared/auth/guards";
import { formatVnd, storefrontServerApi } from "@/features/storefront/api/storefront.server";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProductsCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const { q, category } = await searchParams;
  const auth = await getServerAuthContext().catch(() => null);
  const products = await storefrontServerApi.listProducts({ q, category, size: 24 }).catch(() => []);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated={Boolean(auth)} email={auth?.email} roles={auth?.roles ?? []} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold tracking-tight">Thiết bị & linh kiện</h1>
        <form action="/products" method="get" className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q ?? ""} placeholder="Tìm sản phẩm, thương hiệu..." className="pl-9 bg-surface" />
          </div>
          <Button type="submit">Tìm</Button>
        </form>

        {products.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted-foreground">
            Không tìm thấy sản phẩm phù hợp.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((prod) => (
              <Link
                key={prod.id}
                href={`/products/${prod.id}`}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="text-[11px]">{prod.brand}</Badge>
                    {prod.installable ? (
                      <Badge className="bg-accent text-accent-foreground text-[11px] hover:bg-accent">
                        Hỗ trợ lắp đặt
                      </Badge>
                    ) : null}
                  </div>
                  <h2 className="mt-3 text-base font-semibold">{prod.name}</h2>
                  {prod.merchantName ? (
                    <p className="mt-1 text-xs text-muted-foreground">{prod.merchantName}</p>
                  ) : null}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="text-sm font-bold text-primary">{formatVnd(prod.unitPrice)}</span>
                  <span className="text-xs text-muted-foreground">
                    {prod.availableQty > 0 ? `Còn ${prod.availableQty}` : "Hết hàng"}
                  </span>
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
