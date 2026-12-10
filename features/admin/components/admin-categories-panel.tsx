"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Droplets,
  Flame,
  FolderTree,
  Pencil,
  Power,
  Plus,
  Refrigerator,
  Settings,
  Shield,
  Sparkles,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { adminHttpApi } from "../api/admin.http";
import { AdminCategoryDrawer } from "./admin-category-drawer";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  ACTIVE_SERVICE_CATEGORIES_QUERY_KEY,
  RISK_LEVEL_LABELS,
  type AdminServiceCategoryItem,
} from "@/shared/api/service-categories";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  wind: Wind,
  wrench: Wrench,
  zap: Zap,
  droplets: Droplets,
  refrigerator: Refrigerator,
  flame: Flame,
  shield: Shield,
  sparkles: Sparkles,
  settings: Settings,
};

export function renderCategoryGlyph(iconName?: string | null) {
  const Icon = (iconName && CATEGORY_ICONS[iconName]) || FolderTree;
  return <Icon className="h-4 w-4" aria-hidden="true" />;
}

export function AdminCategoriesPanel() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = React.useState(1);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<AdminServiceCategoryItem | null>(null);

  const activeParam =
    statusFilter === "ACTIVE" ? true : statusFilter === "INACTIVE" ? false : undefined;

  const categoriesQuery = useQuery({
    queryKey: ["admin", "service-categories", search.trim(), statusFilter, page] as const,
    queryFn: () =>
      adminHttpApi.listServiceCategories({
        q: search.trim() || undefined,
        active: activeParam,
        page,
        size: 20,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; active: boolean; version?: number }) =>
      adminHttpApi.updateServiceCategoryStatus(vars.id, vars.active, vars.version),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "service-categories"] });
      void queryClient.invalidateQueries({ queryKey: ACTIVE_SERVICE_CATEGORIES_QUERY_KEY });
      toast.success(
        updated.active
          ? `Đã kích hoạt danh mục "${updated.name}".`
          : `Đã tạm ngưng danh mục "${updated.name}".`
      );
    },
    onError: (err) => {
      if (
        err instanceof GatewayApiError &&
        (err.status === 409 || err.errorCode === "CONFLICT")
      ) {
        toast.error(
          "Danh mục vừa được quản trị viên khác cập nhật. Đang tải lại danh sách mới nhất."
        );
        void queryClient.invalidateQueries({ queryKey: ["admin", "service-categories"] });
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái danh mục."
      );
    },
  });

  const openCreate = React.useCallback(() => {
    setEditTarget(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = React.useCallback((cat: AdminServiceCategoryItem) => {
    setEditTarget(cat);
    setDrawerOpen(true);
  }, []);

  const handleSaved = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "service-categories"] });
    void queryClient.invalidateQueries({ queryKey: ACTIVE_SERVICE_CATEGORIES_QUERY_KEY });
  }, [queryClient]);

  const columns = React.useMemo<DataTableColumn<AdminServiceCategoryItem>[]>(
    () => [
      {
        id: "name",
        header: "Danh mục",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center gap-3 min-w-0">
              {item.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.thumbnailUrl}
                  alt={item.name}
                  className="h-9 w-9 shrink-0 rounded-md border border-border object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  {renderCategoryGlyph(item.iconName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">{item.name}</p>
                {item.description ? (
                  <p
                    className="max-w-xs truncate text-xs text-muted-foreground"
                    title={item.description}
                  >
                    {item.description}
                  </p>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        id: "code",
        header: "Mã danh mục",
        cell: ({ row }) => (
          <code className="rounded bg-muted px-2 py-0.5 text-xs font-mono text-foreground">
            {row.original.code}
          </code>
        ),
      },
      {
        id: "qualification",
        header: "Rủi ro & Chứng chỉ",
        cell: ({ row }) => {
          const item = row.original;
          const risk = item.riskLevel ?? (item.requiresQualification ? "HIGH" : "LOW");
          const reqCount = item.requirements?.length ?? item.qualificationCount ?? 0;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={risk === "HIGH" ? "destructive" : risk === "MEDIUM" ? "warning" : "secondary"}
                className="text-xs"
              >
                {RISK_LEVEL_LABELS[risk]}
              </Badge>
              {reqCount > 0 ? (
                <Badge variant="outline" className="text-xs">
                  {reqCount} hồ sơ
                </Badge>
              ) : item.requiresQualification ? (
                <Badge variant="outline" className="text-xs">
                  Bắt buộc xác minh
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">Không bắt buộc</span>
              )}
              {typeof item.policyVersion === "number" && (reqCount > 0 || item.policyVersion > 1) ? (
                <span className="tabular-nums text-xs text-muted-foreground">
                  v{item.policyVersion}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "workmanship",
        header: "Bảo hành tay nghề",
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-muted-foreground">
            {row.original.minWorkmanshipDays}–{row.original.maxWorkmanshipDays} ngày (mặc định{" "}
            {row.original.defaultWorkmanshipDays})
          </span>
        ),
      },
      {
        id: "usage",
        header: "Liên kết",
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-muted-foreground">
            {row.original.offeringCount} dịch vụ · {row.original.qualificationCount} chứng chỉ
          </span>
        ),
      },
      {
        id: "status",
        header: "Trạng thái",
        cell: ({ row }) => (
          <StatusBadge status={row.original.active ? "ACTIVE" : "INACTIVE"} />
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Thao tác</span>,
        cell: ({ row }) => {
          const item = row.original;
          const isToggling =
            statusMutation.isPending && statusMutation.variables?.id === item.id;
          return (
            <div className="flex justify-end">
              <RowActionsMenu
                ariaLabel={`Thao tác cho danh mục ${item.name}`}
                disabled={isToggling}
                primaryAction={{
                  label: "Chỉnh sửa",
                  icon: Pencil,
                  onClick: () => openEdit(item),
                }}
                groups={[
                  {
                    id: "lifecycle",
                    items: [
                      {
                        id: "edit",
                        label: "Chỉnh sửa thông tin",
                        icon: Pencil,
                        onSelect: () => openEdit(item),
                      },
                      {
                        id: "toggle-status",
                        label: item.active ? "Tạm ngưng danh mục" : "Kích hoạt danh mục",
                        icon: Power,
                        onSelect: () =>
                          statusMutation.mutate({
                            id: item.id,
                            active: !item.active,
                            version: item.version,
                          }),
                      },
                    ],
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [openEdit, statusMutation]
  );

  const pageData = categoriesQuery.data;
  const items = pageData?.items ?? [];
  const pagination = pageData?.pagination;

  return (
    <div className="space-y-4">
      {categoriesQuery.isPending ? (
        <div
          className="space-y-3 rounded-xl border border-border bg-card p-5"
          role="status"
          aria-busy="true"
          aria-label="Đang tải danh mục dịch vụ"
        >
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : categoriesQuery.isError ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              Không thể tải danh sách danh mục dịch vụ
            </p>
            <p className="text-xs text-muted-foreground">
              {categoriesQuery.error instanceof Error
                ? categoriesQuery.error.message
                : "Kết nối tới máy chủ thất bại."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void categoriesQuery.refetch()}
          >
            Thử lại
          </Button>
        </div>
      ) : (
        <>
          <DataTable
            data={items}
            columns={columns}
            serverSide
            searchPlaceholder="Tìm theo tên hoặc mã danh mục..."
            searchAriaLabel="Tìm danh mục dịch vụ"
            searchValue={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            emptyMessage="Không tìm thấy danh mục dịch vụ phù hợp."
            renderMobileCard={(item) => (
              <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                      {renderCategoryGlyph(item.iconName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {item.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {item.code}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={item.active ? "ACTIVE" : "INACTIVE"} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                  <Badge variant="outline">
                    {RISK_LEVEL_LABELS[
                      item.riskLevel ?? (item.requiresQualification ? "HIGH" : "LOW")
                    ]}
                  </Badge>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(item)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Chỉnh sửa
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        statusMutation.mutate({
                          id: item.id,
                          active: !item.active,
                          version: item.version,
                        })
                      }
                    >
                      {item.active ? "Tạm ngưng" : "Kích hoạt"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            toolbarSlot={
              <div className="flex flex-wrap items-center gap-2">
                <NativeSelect
                  aria-label="Lọc trạng thái danh mục"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
                    setPage(1);
                  }}
                  className="h-9 w-44 text-xs"
                >
                  <NativeSelectOption value="ALL">Tất cả trạng thái</NativeSelectOption>
                  <NativeSelectOption value="ACTIVE">Đang hoạt động</NativeSelectOption>
                  <NativeSelectOption value="INACTIVE">Tạm ngưng</NativeSelectOption>
                </NativeSelect>
                <Button type="button" size="sm" onClick={openCreate}>
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Thêm danh mục
                </Button>
              </div>
            }
          />

          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {pagination.page} / {pagination.totalPages} ({pagination.totalItems} danh mục)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <AdminCategoryDrawer
        open={drawerOpen}
        editTarget={editTarget}
        onClose={() => setDrawerOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}
