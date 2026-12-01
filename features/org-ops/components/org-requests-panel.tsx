"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, FileText, Receipt, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import type { OrgServiceRequestItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import {
  calculateQuotationPreview,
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

const REVISED_QUOTE_BOOKING_STATUSES = new Set(["ASSIGNED", "IN_PROGRESS"]);

type QuotationAction = {
  request: OrgServiceRequestItem;
  mode: "ISSUE" | "REVISE";
};

export function OrgRequestsPanel({
  organizationId,
  initialRequests,
  initialError = null,
}: {
  organizationId: string;
  initialRequests: OrgServiceRequestItem[];
  initialError?: string | null;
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

  const checkQuotationMutation = useMutation({
    mutationFn: async ({ request, mode }: QuotationAction) => {
      if (mode === "REVISE") {
        const bookingId = request.repairBookingId;
        if (!bookingId) throw new Error("Yêu cầu chưa có lịch sửa chữa.");
        const booking = await orgOpsHttpApi.getBooking(organizationId, bookingId);
        if (!REVISED_QUOTE_BOOKING_STATUSES.has(booking.status)) {
          throw new Error("Chỉ gửi báo giá phát sinh khi lịch đã được phân công hoặc đang thực hiện.");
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
        cell: ({ row }) => (
          <span className="font-mono text-xs" title={row.original.id}>
            #{formatShortId(row.original.id)}
          </span>
        ),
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
                <span className="text-xs text-muted-foreground">—</span>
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
