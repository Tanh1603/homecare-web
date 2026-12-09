"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Eye,
  FolderKanban,
  PauseCircle,
  Scale,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  LEGAL_ENTITY_TYPE_LABELS,
  ORGANIZATION_TYPE_LABELS,
  type Organization,
  type OrganizationStatus,
} from "@/features/organizations/contracts/organization";
import {
  approveOrganizationAction,
  reactivateOrganizationAction,
} from "@/features/admin/lib/org-review-actions";
import { formatOrgClassification } from "@/features/admin/lib/admin-labels";
import {
  OrganizationActionDialogs,
  type OrganizationDialogState,
} from "@/features/admin/components/organization-action-dialogs";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ContextInspector } from "@/shared/ui/context-inspector";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { cn, formatDateTime } from "@/shared/lib/utils";

type StatusFilter = "ALL" | OrganizationStatus;

const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "SUSPENDED", label: "Tạm ngưng" },
  { value: "BANNED", label: "Cấm vĩnh viễn" },
  { value: "REJECTED", label: "Từ chối" },
];

export function OrganizationsTable({
  initialData,
  initialStatus = "ALL",
  initialQuery = "",
  initialSortBy = "createdAt",
  initialSortDir = "desc",
}: {
  initialData: Organization[];
  initialStatus?: StatusFilter;
  initialQuery?: string;
  initialSortBy?: string;
  initialSortDir?: "asc" | "desc";
}) {
  const router = useRouter();
  const [rowOverrides, setRowOverrides] = React.useState<
    Record<string, Organization>
  >({});
  const [prevInitialQuery, setPrevInitialQuery] = React.useState(initialQuery);
  const [query, setQuery] = React.useState(initialQuery);
  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    setQuery(initialQuery);
  }
  const [dialog, setDialog] = React.useState<OrganizationDialogState>(null);
  const [detailTarget, setDetailTarget] = React.useState<Organization | null>(
    null
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const rows = React.useMemo(
    () => initialData.map((r) => rowOverrides[r.id] ?? r),
    [initialData, rowOverrides]
  );

  const navigateWithParams = React.useCallback(
    (next: {
      status?: StatusFilter;
      q?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
    }) => {
      const params = new URLSearchParams();
      const targetStatus = next.status ?? initialStatus;
      const targetQuery = (next.q ?? query).trim();
      const targetSortBy = next.sortBy ?? initialSortBy;
      const targetSortDir = next.sortDir ?? initialSortDir;

      if (targetStatus !== "ALL") params.set("status", targetStatus);
      if (targetQuery) params.set("q", targetQuery);
      if (targetSortBy !== "createdAt") params.set("sortBy", targetSortBy);
      if (targetSortDir !== "desc") params.set("sortDir", targetSortDir);
      params.set("page", "1");
      router.replace(`/admin/organizations?${params.toString()}`);
    },
    [initialSortBy, initialSortDir, initialStatus, query, router]
  );

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === initialQuery.trim()) return;
    const timer = window.setTimeout(() => {
      navigateWithParams({ q: trimmed });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [initialQuery, navigateWithParams, query]);

  const sortValue = `${initialSortBy}:${initialSortDir}`;

  function replaceRow(updated: Organization) {
    setRowOverrides((prev) => ({ ...prev, [updated.id]: updated }));
    setDetailTarget((prev) => (prev && prev.id === updated.id ? updated : prev));
  }

  async function handleQuickApprove(org: Organization) {
    setBusyId(org.id);
    try {
      const updated = await approveOrganizationAction(org);
      if (updated) replaceRow(updated);
    } finally {
      setBusyId(null);
    }
  }

  async function handleReactivate(org: Organization) {
    setBusyId(org.id);
    try {
      const updated = await reactivateOrganizationAction(org);
      if (updated) replaceRow(updated);
    } finally {
      setBusyId(null);
    }
  }

  const columns: DataTableColumn<Organization>[] = [
    {
      accessorKey: "name",
      header: "Tổ chức",
      cell: ({ row }) => {
        const org = row.original;
        const typeLabel = ORGANIZATION_TYPE_LABELS[org.type] ?? org.type;
        const legalLabel = org.legalEntityType
          ? (LEGAL_ENTITY_TYPE_LABELS[org.legalEntityType] ??
            org.legalEntityType)
          : null;
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/admin/organizations/${org.id}`}
                className="group inline-flex items-center gap-1 font-medium text-foreground hover:text-primary transition-colors"
              >
                <span className="group-hover:underline underline-offset-2">
                  {org.name}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
              <Badge variant="secondary" className="text-xs font-normal">
                {formatOrgClassification(typeLabel, legalLabel)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {org.taxCode ? `MST: ${org.taxCode}` : ""}
              {org.taxCode && org.city ? " · " : ""}
              {org.city || ""}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "phone",
      header: "Liên hệ & Địa chỉ",
      cell: ({ row }) => (
        <div className="text-xs space-y-0.5">
          <p className="font-medium text-foreground tabular-nums">
            {row.original.phone}
          </p>
          <p className="max-w-60 truncate text-muted-foreground">
            {row.original.address || row.original.city}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Trạng thái",
      cell: ({ row }) => (
        <div className="space-y-1">
          <StatusBadge status={row.original.status} />
          {row.original.pendingLegalEntityUpgrade ? (
            <p className="text-xs font-medium text-warning">
              Chờ duyệt nâng cấp pháp nhân
            </p>
          ) : null}
          {row.original.pendingTypeUpgrade ? (
            <p className="text-xs font-medium text-warning">
              Chờ duyệt mở rộng lĩnh vực
            </p>
          ) : null}
          {row.original.rejectReason ? (
            <p
              className="max-w-50 truncate text-xs text-destructive-text"
              title={row.original.rejectReason}
            >
              {row.original.rejectReason}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <span className="block text-right">Thao tác</span>,
      cell: ({ row }) => {
        const org = row.original;
        const disabled = busyId === org.id;
        return (
          <div className="flex justify-end">
            <RowActionsMenu
              ariaLabel={`Mở menu thao tác cho ${org.name}`}
              disabled={disabled}
              primaryAction={
                org.status === "PENDING"
                  ? {
                      label: "Phê duyệt",
                      icon: CheckCircle2,
                      variant: "default",
                      onClick: () => handleQuickApprove(org),
                    }
                  : null
              }
              groups={[
                {
                  id: "navigation",
                  items: [
                    {
                      id: "workspace",
                      label: "Mở không gian quản lý",
                      icon: FolderKanban,
                      href: `/admin/organizations/${org.id}`,
                    },
                    {
                      id: "technicians",
                      label: "Quản lý kỹ thuật viên",
                      icon: Wrench,
                      href: `/admin/organizations/${org.id}/technicians`,
                    },
                    {
                      id: "inspect",
                      label: "Xem nhanh hồ sơ",
                      icon: Eye,
                      onSelect: () => setDetailTarget(org),
                    },
                  ],
                },
                {
                  id: "lifecycle",
                  items: [
                    {
                      id: "approve",
                      label: "Phê duyệt hồ sơ",
                      icon: CheckCircle2,
                      hidden: org.status !== "PENDING",
                      onSelect: () => handleQuickApprove(org),
                    },
                    {
                      id: "approve-upgrade",
                      label: "Duyệt nâng cấp pháp nhân",
                      icon: ShieldCheck,
                      hidden:
                        !org.pendingLegalEntityUpgrade ||
                        org.status !== "APPROVED",
                      onSelect: () =>
                        setDialog({ kind: "APPROVE_UPGRADE", org }),
                    },
                    {
                      id: "approve-type-upgrade",
                      label: "Duyệt nâng cấp lĩnh vực",
                      icon: ShieldCheck,
                      hidden:
                        !org.pendingTypeUpgrade || org.status !== "APPROVED",
                      onSelect: () =>
                        setDialog({ kind: "APPROVE_TYPE_UPGRADE", org }),
                    },
                    {
                      id: "reactivate",
                      label: "Kích hoạt lại",
                      icon: CheckCircle2,
                      hidden: org.status !== "SUSPENDED",
                      onSelect: () => handleReactivate(org),
                    },
                    {
                      id: "appeal",
                      label: "Xử lý kháng cáo",
                      icon: Scale,
                      hidden:
                        org.status !== "SUSPENDED" && org.status !== "BANNED",
                      onSelect: () => setDialog({ kind: "APPEAL", org }),
                    },
                  ],
                },
                {
                  id: "danger",
                  items: [
                    {
                      id: "reject",
                      label: "Từ chối hồ sơ",
                      icon: XCircle,
                      destructive: true,
                      hidden: org.status !== "PENDING",
                      onSelect: () => setDialog({ kind: "REJECT", org }),
                    },
                    {
                      id: "suspend",
                      label: "Tạm ngưng hoạt động",
                      icon: PauseCircle,
                      destructive: true,
                      hidden: org.status !== "APPROVED",
                      onSelect: () => setDialog({ kind: "SUSPEND", org }),
                    },
                    {
                      id: "ban",
                      label: "Cấm vĩnh viễn",
                      icon: Ban,
                      destructive: true,
                      hidden:
                        org.status !== "APPROVED" && org.status !== "SUSPENDED",
                      onSelect: () => setDialog({ kind: "BAN", org }),
                    },
                  ],
                },
              ]}
            />
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_TABS.map((tab) => {
          const active = initialStatus === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              aria-pressed={active}
              onClick={() => navigateWithParams({ status: tab.value })}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "border-primary/30 bg-accent text-accent-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <DataTable
        data={rows}
        columns={columns}
        serverSide
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Tìm tên tổ chức, MST, SĐT, thành phố..."
        emptyMessage="Không có hồ sơ tổ chức nào khớp bộ lọc."
        renderMobileCard={(org) => {
          const disabled = busyId === org.id;
          return (
            <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/admin/organizations/${org.id}`}
                    className="font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {org.name}
                  </Link>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {org.phone}
                    {org.city ? ` · ${org.city}` : ""}
                  </p>
                </div>
                <StatusBadge status={org.status} />
              </div>
              {org.rejectReason ? (
                <p className="text-xs text-destructive-text line-clamp-2">
                  {org.rejectReason}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                {org.status === "PENDING" ? (
                  <Button
                    size="sm"
                    disabled={disabled}
                    onClick={() => handleQuickApprove(org)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Phê duyệt
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/admin/organizations/${org.id}`}>
                      Mở không gian
                    </Link>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => setDetailTarget(org)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Xem nhanh
                </Button>
              </div>
            </div>
          );
        }}
        toolbarSlot={
          <div className="w-48">
            <NativeSelect
              aria-label="Sắp xếp tổ chức"
              value={sortValue}
              onChange={(e) => {
                const [nextSortBy, nextSortDir] = e.target.value.split(":");
                navigateWithParams({
                  sortBy: nextSortBy,
                  sortDir: nextSortDir === "asc" ? "asc" : "desc",
                });
              }}
              className="text-xs font-medium"
            >
              <NativeSelectOption value="createdAt:desc">
                Mới đăng ký nhất
              </NativeSelectOption>
              <NativeSelectOption value="createdAt:asc">
                Đăng ký cũ nhất
              </NativeSelectOption>
              <NativeSelectOption value="name:asc">
                Tên tổ chức (A → Z)
              </NativeSelectOption>
              <NativeSelectOption value="name:desc">
                Tên tổ chức (Z → A)
              </NativeSelectOption>
              <NativeSelectOption value="status:asc">
                Theo trạng thái
              </NativeSelectOption>
            </NativeSelect>
          </div>
        }
      />

      <ContextInspector
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Hồ sơ tổ chức: ${detailTarget?.name ?? ""}`}
        subtitle="Xem nhanh pháp lý, liên hệ và trạng thái kiểm duyệt."
        className="max-w-lg"
        footer={
          detailTarget ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDetailTarget(null)}
              >
                Đóng
              </Button>
              <Button size="sm" asChild>
                <Link href={`/admin/organizations/${detailTarget.id}`}>
                  <FolderKanban className="h-3.5 w-3.5" />
                  Mở không gian quản lý
                </Link>
              </Button>
            </div>
          ) : null
        }
      >
        {detailTarget ? (
          <div className="grid gap-3.5 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs text-muted-foreground">
                Lĩnh vực hoạt động
              </span>
              <p className="font-medium">
                {ORGANIZATION_TYPE_LABELS[detailTarget.type] ??
                  detailTarget.type}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Loại hình pháp lý
              </span>
              <p className="font-medium">
                {detailTarget.legalEntityType
                  ? (LEGAL_ENTITY_TYPE_LABELS[detailTarget.legalEntityType] ??
                    detailTarget.legalEntityType)
                  : "—"}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Trạng thái</span>
              <div className="mt-0.5">
                <StatusBadge status={detailTarget.status} />
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Mã số thuế</span>
              <p className="font-medium font-mono text-xs">
                {detailTarget.taxCode || "—"}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Điện thoại</span>
              <p className="font-medium tabular-nums">
                {detailTarget.phone || "—"}
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="text-xs text-muted-foreground">Địa chỉ</span>
              <p className="font-medium">
                {detailTarget.address || detailTarget.city || "—"}
                {detailTarget.address && detailTarget.city
                  ? `, ${detailTarget.city}`
                  : ""}
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="text-xs text-muted-foreground">Mô tả</span>
              <p className="font-medium whitespace-pre-wrap">
                {detailTarget.description || "—"}
              </p>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <span className="text-xs text-muted-foreground">
                Tài liệu chứng minh pháp lý
              </span>
              <EvidenceDocumentsList
                value={detailTarget.identityEvidenceRefs}
                organizationId={detailTarget.id}
              />
            </div>
            <div className="sm:col-span-2">
              <span className="text-xs text-muted-foreground">
                Ngày tạo / Cập nhật
              </span>
              <p className="text-xs tabular-nums">
                {formatDateTime(detailTarget.createdAt)} ·{" "}
                {formatDateTime(detailTarget.updatedAt)}
              </p>
            </div>
            {detailTarget.rejectReason ? (
              <div className="sm:col-span-2">
                <span className="text-xs text-muted-foreground">
                  Lý do từ chối / Tạm ngưng
                </span>
                <p className="font-medium text-destructive">
                  {detailTarget.rejectReason}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </ContextInspector>

      <OrganizationActionDialogs
        dialog={dialog}
        onClose={() => setDialog(null)}
        onUpdated={replaceRow}
      />
    </div>
  );
}
