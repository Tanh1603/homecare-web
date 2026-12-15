"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";
import {
  reviewsHttpApi,
  type PublicReviewItem,
  type RatingSummary,
} from "../api/reviews.http";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { formatDate } from "@/shared/lib/utils";

type ReviewTab = "service" | "product";

function RatingSummaryBlock({
  summary,
  scopeLabel,
  loading,
  error,
  onRetry,
}: {
  summary?: RatingSummary;
  scopeLabel: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 border-destructive/40 bg-destructive/5 p-4 text-sm">
        <span className="text-destructive">Không tải được tổng hợp đánh giá: {error}</span>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Thử lại
        </Button>
      </Card>
    );
  }

  if (loading && !summary) {
    return (
      <Card className="p-6 text-sm text-muted-foreground">
        Đang tải tổng hợp đánh giá...
      </Card>
    );
  }

  const total = summary?.reviewCount ?? 0;
  const avg = summary?.ratingAvg ?? 0;

  return (
    <Card className="p-5">
      <div className="grid gap-6 md:grid-cols-[200px_1fr] md:items-center">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {scopeLabel}
          </p>
          {total > 0 ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-semibold tabular-nums text-foreground">
                  {avg.toFixed(1).replace(".", ",")}
                </span>
                <span className="text-sm text-muted-foreground">/ 5</span>
              </div>
              <div className="flex items-center gap-0.5 text-amber-500">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star
                    key={idx}
                    className={`h-4 w-4 ${idx < Math.round(avg) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {total} đánh giá đã công khai
              </p>
            </>
          ) : (
            <p className="pt-2 text-base font-medium text-muted-foreground">
              Chưa có đánh giá
            </p>
          )}
        </div>

        <div className="space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = summary?.distribution?.[String(star)] ?? 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={star} className="grid grid-cols-[44px_1fr_44px] items-center gap-3 text-xs">
                <span className="font-medium text-muted-foreground tabular-nums">{star} sao</span>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-right font-medium tabular-nums text-foreground">{count}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

export function OrgReviewsPanel({
  organizationId,
  supportsServices = true,
  supportsCommerce = true,
}: {
  organizationId: string;
  supportsServices?: boolean;
  supportsCommerce?: boolean;
}) {
  const defaultTab: ReviewTab = supportsServices ? "service" : "product";
  const [activeTab, setActiveTab] = React.useState<ReviewTab>(defaultTab);
  const [selectedProductId, setSelectedProductId] = React.useState("");
  const [ratingFilter, setRatingFilter] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const pageSize = 10;

  const productsQuery = useQuery({
    queryKey: ["org-review-products", organizationId],
    queryFn: () => reviewsHttpApi.orgListProductsForFilter(organizationId),
    enabled: supportsCommerce,
    staleTime: 60_000,
  });

  const productNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const p of productsQuery.data ?? []) {
      map.set(p.id, p.name);
    }
    return map;
  }, [productsQuery.data]);

  const parsedRating = ratingFilter ? Number(ratingFilter) : null;

  const summaryQuery = useQuery({
    queryKey: ["org-reviews-summary", organizationId, activeTab, activeTab === "product" ? selectedProductId : ""],
    queryFn: () =>
      activeTab === "service"
        ? reviewsHttpApi.orgGetServiceReviewSummary(organizationId)
        : reviewsHttpApi.orgGetProductReviewSummary(organizationId, selectedProductId || undefined),
    staleTime: 30_000,
  });

  const listQuery = useQuery({
    queryKey: [
      "org-reviews-list",
      organizationId,
      activeTab,
      activeTab === "product" ? selectedProductId : "",
      parsedRating,
      appliedSearch,
      page,
    ],
    queryFn: () =>
      activeTab === "service"
        ? reviewsHttpApi.orgListServiceReviews(organizationId, {
            rating: parsedRating,
            q: appliedSearch || undefined,
            page,
            size: pageSize,
          })
        : reviewsHttpApi.orgListProductReviews(organizationId, {
            productId: selectedProductId || undefined,
            rating: parsedRating,
            q: appliedSearch || undefined,
            page,
            size: pageSize,
          }),
    staleTime: 30_000,
  });

  const columns = React.useMemo<DataTableColumn<PublicReviewItem>[]>(() => {
    const cols: DataTableColumn<PublicReviewItem>[] = [
      {
        accessorKey: "authorName",
        header: "Khách hàng",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-foreground">
              {row.original.authorName || "Khách hàng"}
            </span>
            {row.original.verified ? (
              <CheckCircle2
                className="h-3.5 w-3.5 text-emerald-600"
                aria-label="Đã xác thực"
              />
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: "rating",
        header: "Điểm",
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1 font-medium tabular-nums">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{row.original.rating}/5</span>
          </div>
        ),
      },
      {
        accessorKey: "comment",
        header: "Nội dung",
        cell: ({ row }) => (
          <p className="max-w-md whitespace-pre-wrap text-sm text-foreground">
            {row.original.comment || `Đánh giá ${row.original.rating}/5 sao`}
          </p>
        ),
      },
    ];

    if (activeTab === "product") {
      cols.splice(1, 0, {
        accessorKey: "targetId",
        header: "Sản phẩm",
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {productNameById.get(row.original.targetId) ?? row.original.targetId.slice(0, 8)}
          </span>
        ),
      });
    }

    cols.push({
      accessorKey: "createdAt",
      header: "Ngày",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDate(row.original.createdAt)}
        </span>
      ),
    });

    return cols;
  }, [activeTab, productNameById]);

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination ?? {
    page,
    size: pageSize,
    totalItems: 0,
    totalPages: 1,
  };

  function handleTabChange(next: ReviewTab) {
    setActiveTab(next);
    setPage(1);
    setRatingFilter("");
    setSearchInput("");
    setAppliedSearch("");
    if (next === "service") {
      setSelectedProductId("");
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {supportsServices ? (
          <Button
            type="button"
            size="sm"
            variant={activeTab === "service" ? "default" : "outline"}
            onClick={() => handleTabChange("service")}
          >
            Đánh giá dịch vụ
          </Button>
        ) : null}
        {supportsCommerce ? (
          <Button
            type="button"
            size="sm"
            variant={activeTab === "product" ? "default" : "outline"}
            onClick={() => handleTabChange("product")}
          >
            Đánh giá sản phẩm
          </Button>
        ) : null}
      </div>

      <RatingSummaryBlock
        summary={summaryQuery.data}
        scopeLabel={
          activeTab === "service"
            ? "Điểm đánh giá đơn vị cung cấp"
            : selectedProductId
              ? `Đánh giá sản phẩm: ${productNameById.get(selectedProductId) ?? "Đã chọn"}`
              : "Tổng hợp đánh giá sản phẩm của tổ chức"
        }
        loading={summaryQuery.isLoading}
        error={summaryQuery.error instanceof Error ? summaryQuery.error.message : null}
        onRetry={() => void summaryQuery.refetch()}
      />

      <Card className="p-4">
        <form
          onSubmit={handleSearchSubmit}
          className={`grid gap-3 ${activeTab === "product" ? "md:grid-cols-5" : "md:grid-cols-4"}`}
        >
          <Input
            aria-label="Tìm nội dung đánh giá"
            placeholder="Tìm nội dung hoặc tên khách hàng..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="md:col-span-2"
          />
          {activeTab === "product" ? (
            <NativeSelect
              aria-label="Chọn sản phẩm"
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setPage(1);
              }}
            >
              <NativeSelectOption value="">Tất cả sản phẩm</NativeSelectOption>
              {(productsQuery.data ?? []).map((p) => (
                <NativeSelectOption key={p.id} value={p.id}>
                  {p.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : null}
          <NativeSelect
            aria-label="Lọc theo số sao"
            value={ratingFilter}
            onChange={(e) => {
              setRatingFilter(e.target.value);
              setPage(1);
            }}
          >
            <NativeSelectOption value="">Tất cả số sao</NativeSelectOption>
            <NativeSelectOption value="5">5 sao</NativeSelectOption>
            <NativeSelectOption value="4">4 sao</NativeSelectOption>
            <NativeSelectOption value="3">3 sao</NativeSelectOption>
            <NativeSelectOption value="2">2 sao</NativeSelectOption>
            <NativeSelectOption value="1">1 sao</NativeSelectOption>
          </NativeSelect>
          <Button type="submit" size="sm" disabled={listQuery.isFetching}>
            <Search className="h-3.5 w-3.5" />
            Lọc
          </Button>
        </form>
      </Card>

      {listQuery.error ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-destructive/40 bg-destructive/5 p-4 text-sm">
          <span className="text-destructive">
            Không tải được danh sách đánh giá:{" "}
            {listQuery.error instanceof Error ? listQuery.error.message : "Lỗi kết nối"}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void listQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </Button>
        </Card>
      ) : listQuery.isLoading ? (
        <Card className="p-6 text-sm text-muted-foreground">Đang tải danh sách đánh giá...</Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Star}
          title="Chưa có đánh giá phù hợp"
          description="Thử thay đổi bộ lọc số sao hoặc từ khóa tìm kiếm."
        />
      ) : (
        <div className="space-y-3">
          <DataTable hideSearch serverSide data={items} columns={columns} />
          <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Trang {pagination.page} / {Math.max(1, pagination.totalPages)} · Hiển thị{" "}
              {items.length} / {pagination.totalItems} kết quả lọc
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pagination.page <= 1 || listQuery.isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trước
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pagination.page >= pagination.totalPages || listQuery.isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
