"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Check, Eye, FileText, Receipt, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import type { OrgServiceRequestItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import {
  calculateQuotationPreview,
  canIssueRevisedQuotation,
  hasRecordedOnsiteSurvey,
  OrgQuotationDrawer,
  type QuoteDraftLine,
} from "./org-quotation-drawer";
import { useUiStore } from "@/shared/store/ui-store";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { FormDrawer, FormField } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { ContextInspector } from "@/shared/ui/context-inspector";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { Badge } from "@/shared/ui/badge";
import { formatDate, formatShortId, formatVnd } from "@/shared/lib/utils";
import { getServiceCategoryMeta } from "./org-services-panel";

export { calculateQuotationPreview, hasRecordedOnsiteSurvey, type QuoteDraftLine };

const REQUEST_STATUSES = {
  AWAITING_PROVIDER: "Chờ phản hồi",
  DIAGNOSTIC_BOOKED: "Đã đặt khảo sát",
  AWAITING_QUOTATION: "Chờ báo giá",
  QUOTATION_SENT: "Đã gửi báo giá",
  QUOTATION_REJECTED: "Khách từ chối báo giá",
  AWAITING_ALTERNATIVE: "Chờ chọn đối tác khác",
  BOOKED: "Đã chốt lịch",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
} as const;

type QuotationAction = {
  request: OrgServiceRequestItem;
  mode: "ISSUE" | "REVISE";
};

export interface RequestPrimaryActionDescriptor {
  kind: "ACCEPT" | "VIEW_SURVEY" | "ISSUE_QUOTE" | "VIEW_REPAIR" | "NONE";
  label: string;
  stageSummary: string;
}

export function resolveRequestPrimaryAction(
  r: OrgServiceRequestItem
): RequestPrimaryActionDescriptor {
  if (r.status === "AWAITING_PROVIDER") {
    return {
      kind: "ACCEPT",
      label: r.priceType === "FIXED" ? "Nhận việc theo giá cố định" : "Tiếp nhận yêu cầu",
      stageSummary: "Chờ tổ chức tiếp nhận yêu cầu mới",
    };
  }
  if (r.status === "DIAGNOSTIC_BOOKED") {
    if (r.diagnosticBookingId) {
      return {
        kind: "VIEW_SURVEY",
        label: "Xem & điều phối khảo sát",
        stageSummary: "Đang xử lý lịch khảo sát tại nhà",
      };
    }
    return {
      kind: "ISSUE_QUOTE",
      label: "Gửi báo giá",
      stageSummary: "Sẵn sàng kiểm tra kết quả khảo sát để báo giá",
    };
  }
  if (r.status === "AWAITING_QUOTATION") {
    return {
      kind: "ISSUE_QUOTE",
      label: "Phát hành báo giá ban đầu",
      stageSummary: "Chờ tổ chức lập & gửi báo giá cho khách hàng",
    };
  }
  if (r.status === "QUOTATION_SENT") {
    return {
      kind: "NONE",
      label: "Chờ khách hàng duyệt báo giá",
      stageSummary: "Đã gửi báo giá — chờ khách hàng chấp nhận hoặc từ chối",
    };
  }
  if (r.status === "BOOKED" && r.repairBookingId) {
    return {
      kind: "VIEW_REPAIR",
      label: "Mở lịch sửa chữa",
      stageSummary:
        r.priceType === "FIXED"
          ? "Đã chốt lịch giá cố định — điều phối & theo dõi trên lịch hẹn"
          : "Khách đã duyệt báo giá — điều phối & theo dõi lịch sửa chữa",
    };
  }
  return {
    kind: "NONE",
    label: REQUEST_STATUSES[r.status as keyof typeof REQUEST_STATUSES] ?? r.status,
    stageSummary: "Theo dõi thông tin yêu cầu dịch vụ",
  };
}

export function OrgRequestsPanel({
  organizationId,
  initialRequests,
  initialError = null,
  selectedRequestId = null,
  onSelectRequest,
  onOpenBooking,
}: {
  organizationId: string;
  initialRequests: OrgServiceRequestItem[];
  initialError?: string | null;
  selectedRequestId?: string | null;
  onSelectRequest?: (requestId: string | null) => void;
  onOpenBooking?: (bookingId: string) => void;
}) {
  const statusFilter = useUiStore((s) => s.orgRequestsStatusFilter);
  const setStatusFilter = useUiStore((s) => s.setOrgRequestsStatusFilter);

  const [requests, setRequests] =
    React.useState<OrgServiceRequestItem[]>(initialRequests);
  const [loadError, setLoadError] = React.useState<string | null>(initialError);

  const [acceptTarget, setAcceptTarget] =
    React.useState<OrgServiceRequestItem | null>(null);
  const [fixedPriceInput, setFixedPriceInput] = React.useState("");

  const [rejectTarget, setRejectTarget] =
    React.useState<OrgServiceRequestItem | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");

  const [quoteTarget, setQuoteTarget] =
    React.useState<OrgServiceRequestItem | null>(null);
  const [revisedBookingTarget, setRevisedBookingTarget] =
    React.useState<{ request: OrgServiceRequestItem; agreedPrice: number } | null>(null);
  const [paymentBookingId, setPaymentBookingId] = React.useState<string | null>(null);
  const [surveyReport, setSurveyReport] = React.useState<BookingDetailDto | null>(null);
  const [internalSelectedId, setInternalSelectedId] = React.useState<string | null>(null);
  const [isDesktopSplit, setIsDesktopSplit] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const sync = () => setIsDesktopSplit(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const activeSelectedId = onSelectRequest ? selectedRequestId : internalSelectedId;
  const selectRequest = React.useCallback(
    (id: string | null) => {
      if (onSelectRequest) onSelectRequest(id);
      else setInternalSelectedId(id);
    },
    [onSelectRequest]
  );
  const selectedRequest = React.useMemo(
    () => (activeSelectedId ? requests.find((r) => r.id === activeSelectedId) ?? null : null),
    [requests, activeSelectedId]
  );

  const checkQuotationMutation = useMutation({
    mutationFn: async ({ request, mode }: QuotationAction) => {
      if (mode === "REVISE") {
        const bookingId = request.repairBookingId;
        if (!bookingId) throw new Error("Yêu cầu chưa có lịch sửa chữa.");
        const booking = await orgOpsHttpApi.getBooking(organizationId, bookingId);
        if (!canIssueRevisedQuotation(booking)) {
          throw new Error("Chỉ gửi báo giá phát sinh khi lịch đã phân công, đang thực hiện hoặc đang chờ linh kiện.");
        }
        const quotations = await orgOpsHttpApi.listRevisedQuotations(organizationId, bookingId);
        if (quotations.some(({ status }) => status === "SENT")) {
          throw new Error("Đã có báo giá phát sinh chờ khách hàng duyệt.");
        }
        return { kind: "revision" as const, request, agreedPrice: booking.quotedPrice };
      }
      if (!request.requiresOnsiteSurvey) return;
      const surveyNeeded = "Kỹ thuật viên cần xác nhận đã đến và ghi kết quả chẩn đoán trên lịch khảo sát.";
      if (!request.diagnosticBookingId) throw new Error(surveyNeeded);
      const booking = await orgOpsHttpApi.getBooking(organizationId, request.diagnosticBookingId);
      if (!hasRecordedOnsiteSurvey(booking, organizationId)) {
        throw new Error(surveyNeeded);
      }
      return { kind: "survey" as const, booking };
    },
    onSuccess: (result, { request }) => {
      setSurveyReport(result?.kind === "survey" ? result.booking : null);
      const revised = result?.kind === "revision" ? result : null;
      setQuoteTarget(revised ? null : request);
      setRevisedBookingTarget(revised ?? null);
    },
    onError: (err) => toast.error(
      err instanceof Error ? err.message : "Không thể kiểm tra điều kiện báo giá."
    ),
  });

  const reloadMutation = useMutation({
    mutationFn: () => orgOpsHttpApi.listServiceRequests(organizationId),
    onMutate: () => {
      setLoadError(null);
    },
    onSuccess: (next) => {
      setRequests(next);
    },
    onError: (err) => {
      setLoadError(
        err instanceof Error ? err.message : "Không thể tải lại danh sách yêu cầu."
      );
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (vars: { req: OrgServiceRequestItem; fixedPrice: number }) =>
      orgOpsHttpApi.acceptServiceRequest(
        organizationId,
        vars.req.id,
        vars.fixedPrice
      ),
    onSuccess: (updated, vars) => {
      setRequests((prev) =>
        prev.map((item) => (item.id === vars.req.id ? updated : item))
      );
      toast.success("Đã tiếp nhận yêu cầu dịch vụ");
      setAcceptTarget(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể tiếp nhận yêu cầu"
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (vars: { req: OrgServiceRequestItem; reason: string }) =>
      orgOpsHttpApi.rejectServiceRequest(
        organizationId,
        vars.req.id,
        vars.reason
      ),
    onSuccess: (updated, vars) => {
      setRequests((prev) =>
        prev.map((item) => (item.id === vars.req.id ? updated : item))
      );
      toast.success("Đã từ chối yêu cầu & mở luồng chọn đối tác thay thế");
      setRejectReason("");
      setRejectTarget(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể từ chối yêu cầu"
      );
    },
  });

  const saving =
    acceptMutation.isPending ||
    rejectMutation.isPending;
  const reloading = reloadMutation.isPending;

  const onSelectAccept = React.useCallback(
    (req: OrgServiceRequestItem) => {
      if (req.priceType === "FIXED" && req.requestType !== "WARRANTY_CLAIM") {
        setAcceptTarget(req);
        setFixedPriceInput(req.agreedFixedPrice == null ? "" : String(req.agreedFixedPrice));
        return;
      }
      acceptMutation.mutate({ req, fixedPrice: 0 });
    },
    [acceptMutation]
  );

  function handleConfirmFixedAccept(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acceptTarget) return;
    const price = acceptTarget.agreedFixedPrice ?? Number(fixedPriceInput);
    if (!Number.isSafeInteger(price) || (acceptTarget.agreedFixedPrice == null && price <= 0)) {
      toast.error("Vui lòng nhập đơn giá cố định lớn hơn 0 ₫");
      return;
    }
    acceptMutation.mutate({ req: acceptTarget, fixedPrice: price });
  }

  function handleConfirmReject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.error("Vui lòng nhập lý do từ chối yêu cầu");
      return;
    }
    rejectMutation.mutate({ req: rejectTarget, reason: rejectReason.trim() });
  }

  const visibleRequests = React.useMemo(
    () =>
      statusFilter === "ALL"
        ? requests
        : requests.filter((r) => r.status === statusFilter),
    [requests, statusFilter]
  );

  const columns = React.useMemo<DataTableColumn<OrgServiceRequestItem>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Mã YC",
        cell: ({ row }) => {
          const r = row.original;
          const isSelected = activeSelectedId === r.id;
          return (
            <button
              type="button"
              onClick={() => selectRequest(isSelected ? null : r.id)}
              className={`font-mono text-xs underline-offset-2 hover:text-primary hover:underline ${
                isSelected ? "font-semibold text-primary underline" : ""
              }`}
              title={r.id}
            >
              #{formatShortId(r.id)}
            </button>
          );
        },
      },
      {
        accessorKey: "serviceCategory",
        header: "Loại / Danh mục",
        cell: ({ row }) => (
          <div>
            <p className="font-medium">
              {getServiceCategoryMeta(row.original.serviceCategory)?.label ?? "Dịch vụ khác"}
            </p>
            <p className="text-xs text-muted-foreground">
              {row.original.requestType === "WARRANTY_CLAIM"
                ? "Bảo hành"
                : "Sửa chữa"}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "requesterName",
        header: "Khách hàng / Địa chỉ",
        cell: ({ row }) => (
          <div className="max-w-xs">
            <p className="font-medium">
              {row.original.requesterName?.trim() || "Chưa có tên khách hàng"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {row.original.formattedAddress || row.original.address}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "priceType",
        header: "Định giá / Khảo sát",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="text-xs">
              <span className="font-medium">
                {r.priceType === "QUOTE_REQUIRED"
                  ? "Cần báo giá"
                  : r.priceType === "FIXED"
                    ? "Giá cố định"
                    : "Chưa có thông tin giá"}
              </span>
              {r.payments ? (
                <p className="text-muted-foreground">
                  Đã thu {formatVnd(r.payments.collected - r.payments.refunded)} · Còn phải thu {formatVnd(r.payments.outstanding)}
                </p>
              ) : r.agreedFixedPrice != null ? (
                <p className="text-muted-foreground">{formatVnd(r.agreedFixedPrice)}</p>
              ) : null}
              {r.requiresOnsiteSurvey ? (
                <p className="text-muted-foreground">
                  {r.inspectionFee > 0
                    ? `Phí khảo sát ${formatVnd(r.inspectionFee)}`
                    : "Khảo sát miễn phí"}
                </p>
              ) : null}
              {r.inspectionFeeWarningFlag ? (
                <p className="font-medium text-amber-600">
                  Cảnh báo phí khảo sát cao
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: "preferredStart",
        header: "Thời gian mong muốn",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatDate(row.original.preferredStart)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Trạng thái",
        cell: ({ row }) => (
          <Badge variant="secondary">
            {REQUEST_STATUSES[row.original.status as keyof typeof REQUEST_STATUSES]
              ?? "Chưa rõ trạng thái"}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => {
          const r = row.original;
          const isAwaitingProvider = r.status === "AWAITING_PROVIDER";
          const canQuote =
            r.priceType === "QUOTE_REQUIRED" &&
            (r.status === "DIAGNOSTIC_BOOKED" ||
              r.status === "AWAITING_QUOTATION" ||
              r.status === "QUOTATION_SENT");
          const canRevise =
            r.status === "BOOKED" && Boolean(r.repairBookingId);
          const canPaySurvey = Boolean(r.diagnosticBookingId);
          const canPayRepair = Boolean(r.repairBookingId);

          if (!isAwaitingProvider && !canQuote && !canRevise && !canPaySurvey && !canPayRepair) {
            return (
              <div className="text-right">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => selectRequest(r.id)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Chi tiết
                </Button>
              </div>
            );
          }

          return (
            <div className="text-right">
              <RowActionsMenu
                ariaLabel={`Thao tác cho yêu cầu #${formatShortId(r.id)}`}
                groups={[
                  {
                    id: "actions",
                    items: [
                      {
                        id: "detail",
                        label: "Xem chi tiết hành trình",
                        icon: Eye,
                        onSelect: () => selectRequest(r.id),
                      },
                      {
                        id: "accept",
                        label: "Nhận việc",
                        icon: Check,
                        hidden: !isAwaitingProvider,
                        onSelect: () => onSelectAccept(r),
                      },
                      {
                        id: "quote",
                        label:
                          r.status === "QUOTATION_SENT"
                            ? "Phát hành lại báo giá"
                            : "Gửi báo giá",
                        icon: FileText,
                        hidden: !canQuote,
                        disabled: checkQuotationMutation.isPending,
                        onSelect: () => checkQuotationMutation.mutate({ request: r, mode: "ISSUE" }),
                      },
                      {
                        id: "revise-quote",
                        label: "Gửi báo giá phát sinh",
                        icon: FileText,
                        hidden: !canRevise,
                        disabled: checkQuotationMutation.isPending,
                        onSelect: () => checkQuotationMutation.mutate({ request: r, mode: "REVISE" }),
                      },
                      {
                        id: "pay-survey",
                        label: "Thu phí khảo sát",
                        icon: Receipt,
                        hidden: !canPaySurvey,
                        onSelect: () => setPaymentBookingId(r.diagnosticBookingId!),
                      },
                      {
                        id: "pay-repair",
                        label: "Thanh toán sửa chữa",
                        icon: Receipt,
                        hidden: !canPayRepair,
                        onSelect: () => setPaymentBookingId(r.repairBookingId!),
                      },
                    ],
                  },
                  {
                    id: "danger",
                    items: [
                      {
                        id: "reject",
                        label: "Từ chối yêu cầu",
                        icon: X,
                        destructive: true,
                        hidden: !isAwaitingProvider,
                        onSelect: () => {
                          setRejectTarget(r);
                          setRejectReason("");
                        },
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
    [onSelectAccept, checkQuotationMutation]
  );

  return (
    <div className="space-y-4">
      {loadError ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-destructive/40 bg-destructive/5 p-4 text-sm">
          <span className="text-destructive">{loadError}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={reloading}
            onClick={() => reloadMutation.mutate()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {reloading ? "Đang tải..." : "Tải lại"}
          </Button>
        </Card>
      ) : null}

      {requests.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Chưa có yêu cầu dịch vụ nào"
          description="Khi khách hàng gửi yêu cầu sửa chữa, bảo hành hoặc khảo sát đến tổ chức, danh sách sẽ hiển thị tại đây."
        />
      ) : (
        <div
          className={
            selectedRequest
              ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start"
              : ""
          }
        >
          <DataTable
            hideSearch
            serverSide
            data={visibleRequests}
            columns={columns}
            emptyMessage="Không có yêu cầu phù hợp với trạng thái đã chọn."
            toolbarSlot={
              <div className="w-52">
                <NativeSelect
                  aria-label="Lọc trạng thái yêu cầu"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs font-medium"
                >
                  <NativeSelectOption value="ALL">Tất cả trạng thái</NativeSelectOption>
                  {Object.entries(REQUEST_STATUSES).map(([status, label]) => (
                    <NativeSelectOption key={status} value={status}>{label}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            }
          />
          {selectedRequest ? (() => {
            const primary = resolveRequestPrimaryAction(selectedRequest);
            const canQuote =
              selectedRequest.priceType === "QUOTE_REQUIRED" &&
              (selectedRequest.status === "DIAGNOSTIC_BOOKED" ||
                selectedRequest.status === "AWAITING_QUOTATION" ||
                selectedRequest.status === "QUOTATION_SENT");
            const canRevise =
              selectedRequest.status === "BOOKED" &&
              Boolean(selectedRequest.repairBookingId);
            const closeOnMobileOverlay = () => {
              if (!isDesktopSplit) selectRequest(null);
            };
            const detailInner = (
              <div className="space-y-4 text-sm">
                <div className="rounded-lg border border-primary/25 bg-accent/35 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Hành trình &amp; bước tiếp theo
                    </span>
                    <Badge variant="secondary">
                      {REQUEST_STATUSES[selectedRequest.status as keyof typeof REQUEST_STATUSES] ??
                        selectedRequest.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {primary.stageSummary}
                  </p>
                  {primary.kind === "ACCEPT" ? (
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        closeOnMobileOverlay();
                        onSelectAccept(selectedRequest);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {primary.label}
                    </Button>
                  ) : primary.kind === "VIEW_SURVEY" && selectedRequest.diagnosticBookingId ? (
                    onOpenBooking ? (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        onClick={() => onOpenBooking(selectedRequest.diagnosticBookingId!)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        {primary.label}
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="w-full">
                        <Link
                          href={`/org/operations?tab=bookings&selected=${encodeURIComponent(
                            selectedRequest.diagnosticBookingId
                          )}`}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          {primary.label}
                        </Link>
                      </Button>
                    )
                  ) : primary.kind === "ISSUE_QUOTE" ? (
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      disabled={checkQuotationMutation.isPending}
                      onClick={() => {
                        closeOnMobileOverlay();
                        checkQuotationMutation.mutate({
                          request: selectedRequest,
                          mode: "ISSUE",
                        });
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {primary.label}
                    </Button>
                  ) : primary.kind === "VIEW_REPAIR" && selectedRequest.repairBookingId ? (
                    onOpenBooking ? (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        onClick={() => onOpenBooking(selectedRequest.repairBookingId!)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        {primary.label}
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="w-full">
                        <Link
                          href={`/org/operations?tab=bookings&selected=${encodeURIComponent(
                            selectedRequest.repairBookingId
                          )}`}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          {primary.label}
                        </Link>
                      </Button>
                    )
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {canQuote && primary.kind !== "ISSUE_QUOTE" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={checkQuotationMutation.isPending}
                        onClick={() => {
                          closeOnMobileOverlay();
                          checkQuotationMutation.mutate({
                            request: selectedRequest,
                            mode: "ISSUE",
                          });
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {selectedRequest.status === "QUOTATION_SENT"
                          ? "Phát hành lại báo giá"
                          : "Gửi báo giá"}
                      </Button>
                    ) : null}
                    {canRevise ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={checkQuotationMutation.isPending}
                        onClick={() => {
                          closeOnMobileOverlay();
                          checkQuotationMutation.mutate({
                            request: selectedRequest,
                            mode: "REVISE",
                          });
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Gửi báo giá phát sinh
                      </Button>
                    ) : null}
                    {selectedRequest.diagnosticBookingId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          closeOnMobileOverlay();
                          setPaymentBookingId(selectedRequest.diagnosticBookingId!);
                        }}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Thu phí khảo sát
                      </Button>
                    ) : null}
                    {selectedRequest.repairBookingId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          closeOnMobileOverlay();
                          setPaymentBookingId(selectedRequest.repairBookingId!);
                        }}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Thanh toán sửa chữa
                      </Button>
                    ) : null}
                    {selectedRequest.status === "AWAITING_PROVIDER" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-destructive"
                        onClick={() => {
                          closeOnMobileOverlay();
                          setRejectTarget(selectedRequest);
                          setRejectReason("");
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        Từ chối
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3">
                  <div>
                    <span className="text-xs text-muted-foreground">Khách hàng</span>
                    <p className="font-medium">
                      {selectedRequest.requesterName?.trim() || "Chưa có tên khách hàng"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedRequest.formattedAddress || selectedRequest.address}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-xs text-muted-foreground">Định giá</span>
                      <p className="font-medium">
                        {selectedRequest.priceType === "QUOTE_REQUIRED"
                          ? "Cần báo giá"
                          : "Giá cố định"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Khảo sát tại nhà</span>
                      <p className="font-medium">
                        {selectedRequest.requiresOnsiteSurvey
                          ? selectedRequest.inspectionFee > 0
                            ? formatVnd(selectedRequest.inspectionFee)
                            : "Miễn phí"
                          : "Không yêu cầu"}
                      </p>
                    </div>
                  </div>
                  {selectedRequest.payments ? (
                    <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                      <p className="font-semibold text-foreground">Tóm tắt thanh toán</p>
                      <p>
                        Đã thu:{" "}
                        <strong className="tabular-nums">
                          {formatVnd(
                            selectedRequest.payments.collected -
                              selectedRequest.payments.refunded
                          )}
                        </strong>{" "}
                        · Còn lại:{" "}
                        <strong className="tabular-nums">
                          {formatVnd(selectedRequest.payments.outstanding)}
                        </strong>
                      </p>
                    </div>
                  ) : selectedRequest.agreedFixedPrice != null ? (
                    <div>
                      <span className="text-xs text-muted-foreground">Đơn giá đã lưu</span>
                      <p className="font-semibold tabular-nums">
                        {formatVnd(selectedRequest.agreedFixedPrice)}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            );

            return isDesktopSplit ? (
              <aside className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-4 sticky top-4">
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Yêu cầu #{formatShortId(selectedRequest.id)}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {getServiceCategoryMeta(selectedRequest.serviceCategory)?.label ??
                        "Dịch vụ kỹ thuật"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Đóng chi tiết yêu cầu"
                    onClick={() => selectRequest(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {detailInner}
              </aside>
            ) : (
              <ContextInspector
                open={Boolean(selectedRequest)}
                onClose={() => selectRequest(null)}
                title={`Yêu cầu #${formatShortId(selectedRequest.id)}`}
                subtitle={
                  getServiceCategoryMeta(selectedRequest.serviceCategory)?.label ??
                  "Dịch vụ kỹ thuật"
                }
              >
                {detailInner}
              </ContextInspector>
            );
          })() : null}
        </div>
      )}

      {/* Drawer xác nhận đơn giá cố định */}
      <FormDrawer
        open={Boolean(acceptTarget)}
        onClose={() => setAcceptTarget(null)}
        title={`Xác nhận nhận việc #${formatShortId(acceptTarget?.id ?? "")}`}
        description={acceptTarget?.agreedFixedPrice != null ? "Lịch sẽ dùng giá đã lưu khi khách gửi yêu cầu." : "Yêu cầu cũ chưa lưu giá. Xác nhận giá đã thỏa thuận trước khi nhận việc."}
        isDirty={Boolean(fixedPriceInput.trim())}
        saving={saving}
        submitLabel="Xác nhận nhận việc"
        onSubmit={handleConfirmFixedAccept}
      >
        <FormField label="Đơn giá cố định (VNĐ)" htmlFor="accept-fixed-price" required>
          <Input
            id="accept-fixed-price"
            type="number"
            min={acceptTarget?.agreedFixedPrice != null ? 0 : 1}
            readOnly={acceptTarget?.agreedFixedPrice != null}
            value={fixedPriceInput}
            onChange={(e) => setFixedPriceInput(e.target.value)}
          />
        </FormField>
      </FormDrawer>

      {/* Drawer nhập lý do từ chối */}
      <FormDrawer
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Từ chối yêu cầu #${formatShortId(rejectTarget?.id ?? "")}`}
        description="Yêu cầu sẽ chuyển sang trạng thái chờ khách hàng chọn đơn vị thay thế."
        isDirty={Boolean(rejectReason.trim())}
        saving={saving}
        submitLabel="Xác nhận từ chối"
        onSubmit={handleConfirmReject}
      >
        <FormField label="Lý do từ chối" htmlFor="reject-sr-reason" required>
          <Input
            id="reject-sr-reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="VD: Hết lịch kỹ thuật viên trong khung giờ yêu cầu"
          />
        </FormField>
      </FormDrawer>

      <OrgQuotationDrawer
        key={quoteTarget?.id ?? revisedBookingTarget?.request.id ?? "closed"}
        organizationId={organizationId}
        quoteTarget={quoteTarget}
        revisedBookingTarget={revisedBookingTarget}
        surveyReport={surveyReport}
        onClose={() => {
          setQuoteTarget(null);
          setRevisedBookingTarget(null);
        }}
        onOpenPayment={(bookingId) => setPaymentBookingId(bookingId)}
        onIssued={(vars) => {
          if (vars.mode === "REVISE") {
            setRevisedBookingTarget(null);
          } else {
            if (vars.requestId) {
              setRequests((prev) =>
                prev.map((item) =>
                  item.id === vars.requestId
                    ? { ...item, status: "QUOTATION_SENT" }
                    : item
                )
              );
            }
            setQuoteTarget(null);
          }
          reloadMutation.mutate();
        }}
      />

      {paymentBookingId && (
        <OrgBookingPaymentsDrawer
          key={paymentBookingId}
          organizationId={organizationId}
          bookingId={paymentBookingId}
          onClose={() => {
            setPaymentBookingId(null);
            reloadMutation.mutate();
          }}
        />
      )}
    </div>
  );
}
