import Link from "next/link";
import { redirect } from "next/navigation";
import { Package, RotateCcw, Store } from "lucide-react";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgOrdersTable } from "@/features/org-ops/components/org-orders-table";
import { OrgProductsPanel } from "@/features/org-ops/components/org-products-panel";
import { OrgReturnsTable } from "@/features/org-ops/components/org-returns-table";
import { PageHeader } from "@/shared/ui/page-header";
import { EmptyState } from "@/shared/ui/empty-state";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { cn } from "@/shared/lib/utils";

export default async function OrgCommercePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; status?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const supportsCommerce =
    ctx.activeOrganization.type === "COMMERCE" ||
    ctx.activeOrganization.type === "BOTH";
  if (!supportsCommerce) {
    redirect("/org");
  }

  const sp = await searchParams;
  const tab =
    sp.tab === "products"
      ? "products"
      : sp.tab === "returns"
        ? "returns"
        : "orders";
  const page = Math.max(1, Number(sp.page) || 1);
  const orgId = ctx.activeOrganization.organizationId;

  const [ordersPage, productsPage, returnsPage, commerceCapabilities] =
    await Promise.all([
      tab === "orders"
        ? orgOpsApi.listOrdersPage(orgId, page, 20)
        : Promise.resolve(null),
      tab === "products"
        ? orgOpsApi.listProductsPage(orgId, page, 20)
        : Promise.resolve(null),
      tab === "returns"
        ? orgOpsApi.listReturnsPage(orgId, page, 20, sp.status)
        : Promise.resolve(null),
      tab === "returns"
        ? orgOpsApi.getCommerceCapabilities(orgId)
        : Promise.resolve(null),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Thương mại & Linh kiện"
        description="Quản lý đơn hàng vật tư, kho sản phẩm và xử lý yêu cầu trả hàng / hoàn tiền của tổ chức."
      />

      <nav
        aria-label="Phân hệ thương mại"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <Link
          href="/org/commerce?tab=orders"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            tab === "orders"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <Package className="h-3.5 w-3.5" />
          Đơn hàng
        </Link>
        <Link
          href="/org/commerce?tab=products"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            tab === "products"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <Store className="h-3.5 w-3.5" />
          Kho sản phẩm
        </Link>
        <Link
          href="/org/commerce?tab=returns"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            tab === "returns"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Trả hàng / Hoàn tiền
        </Link>
      </nav>

      {tab === "orders" && ordersPage ? (
        ordersPage.items.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Chưa có đơn hàng linh kiện"
            description="Khi khách hàng đặt mua vật tư thuộc tổ chức, đơn hàng sẽ hiển thị tại đây."
          />
        ) : (
          <>
            <OrgOrdersTable
              organizationId={orgId}
              initialOrders={ordersPage.items}
            />
            <ServerPagination
              page={ordersPage.pagination.page}
              totalPages={ordersPage.pagination.totalPages}
              totalItems={ordersPage.pagination.totalItems}
              basePath="/org/commerce"
              searchParams={{ tab: "orders" }}
            />
          </>
        )
      ) : null}

      {tab === "products" && productsPage ? (
        <>
          <OrgProductsPanel
            organizationId={orgId}
            initialProducts={productsPage.items}
          />
          <ServerPagination
            page={productsPage.pagination.page}
            totalPages={productsPage.pagination.totalPages}
            totalItems={productsPage.pagination.totalItems}
            basePath="/org/commerce"
            searchParams={{ tab: "products" }}
          />
        </>
      ) : null}

      {tab === "returns" && returnsPage ? (
        returnsPage.items.length === 0 ? (
          <EmptyState
            icon={RotateCcw}
            title="Chưa có yêu cầu trả hàng nào"
            description="Các yêu cầu hoàn tiền / trả hàng của khách hàng sẽ xuất hiện tại đây."
          />
        ) : (
          <>
            <OrgReturnsTable
              organizationId={orgId}
              currentUserRole={ctx.activeOrganization.role}
              currentUserId={ctx.userId}
              manualRefundClaimEnabled={
                commerceCapabilities?.manualRefundClaimEnabled ?? false
              }
              initialReturns={returnsPage.items}
            />
            <ServerPagination
              page={returnsPage.pagination.page}
              totalPages={returnsPage.pagination.totalPages}
              totalItems={returnsPage.pagination.totalItems}
              basePath="/org/commerce"
              searchParams={{ tab: "returns", status: sp.status }}
            />
          </>
        )
      ) : null}
    </div>
  );
}
