"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, FileText, Plus, Receipt, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { OrgServiceRequestItem } from "../api/org-ops.adapter";
import { bookingPaymentKey, orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import { useUiStore } from "@/shared/store/ui-store";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { FormDrawer, FormField, FormSection } from "@/shared/ui/form-drawer";
import { Textarea } from "@/shared/ui/textarea";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { Badge } from "@/shared/ui/badge";
import { formatDate, formatShortId, formatVnd } from "@/shared/lib/utils";
import { getServiceCategoryMeta } from "./org-services-panel";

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

const DEFAULT_QUOTE_VALID_HOURS = "48";
const SURVEY_BOOKING_STATUSES = new Set([
  "COMPLETED",
  "IN_PROGRESS",
  "WAITING_FOR_PARTS",
  "COMPLETED_PENDING_ACCEPTANCE",
  "ACCEPTED",
]);
const REVISED_QUOTE_BOOKING_STATUSES = new Set(["ASSIGNED", "IN_PROGRESS"]);

type QuotationAction = {
  request: OrgServiceRequestItem;
  mode: "ISSUE" | "REVISE";
};

export function hasRecordedOnsiteSurvey(
  booking: Pick<BookingDetailDto, "purpose" | "providerId" | "status" | "workUpdates">,
  organizationId: string,
): boolean {
  if (
    booking.purpose !== "DIAGNOSTIC" ||
    booking.providerId !== organizationId ||
    !SURVEY_BOOKING_STATUSES.has(booking.status)
  ) {
    return false;
  }
  const updates = booking.workUpdates ?? [];
  const arrival = updates.find(({ kind }) => kind === "ARRIVED");
  return Boolean(arrival && updates.some((update) =>
    update.kind === "DIAGNOSED" &&
    Boolean(update.note?.trim()) &&
    Date.parse(update.createdAt) >= Date.parse(arrival.createdAt)
  ));
}

export interface QuoteDraftLine {
  id?: string;
  type: "LABOR" | "MATERIAL" | "OTHER";
  description: string;
  quantity: number;
  unitPrice: number;
}

function createDraftLine(type: QuoteDraftLine["type"]): QuoteDraftLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    description: "",
    quantity: 1,
    unitPrice: Number.NaN,
  };
}

export function calculateQuotationPreview(
  items: QuoteDraftLine[],
  inspectionFeePaid: number,
  applyCredit = false
): {
  itemsTotal: number;
  inspectionFeeCredit: number;
  totalDueAfterCredit: number;
} {
  const itemsTotal = items.reduce(
    (sum, item) =>
      sum +
      Math.max(0, Number(item.quantity) || 0) *
        Math.max(0, Number(item.unitPrice) || 0),
    0
  );
  const feePaid = Math.max(0, Number(inspectionFeePaid) || 0);
  const inspectionFeeCredit = applyCredit ? Math.min(feePaid, itemsTotal) : 0;
  const totalDueAfterCredit = Math.max(0, itemsTotal - inspectionFeeCredit);
  return { itemsTotal, inspectionFeeCredit, totalDueAfterCredit };
}

function quotationDeadline(validHours: string): string {
  const hours = Math.min(168, Math.max(12, Number(validHours) || 48));
  const bufferMs = hours <= 12 ? 300_000 : hours >= 168 ? -300_000 : 0;
  return new Date(Date.now() + hours * 3_600_000 + bufferMs).toISOString();
}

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
  const [lines, setLines] = React.useState<QuoteDraftLine[]>([]);
  const [quotationNotes, setQuotationNotes] = React.useState("");
  const [supersedeReason, setSupersedeReason] = React.useState("");
  const [revisionReason, setRevisionReason] = React.useState("");
  const [validHours, setValidHours] = React.useState(DEFAULT_QUOTE_VALID_HOURS);
  const [paymentBookingId, setPaymentBookingId] = React.useState<string | null>(null);

  const isRequote = quoteTarget?.status === "QUOTATION_SENT";
  const applyCreditByPolicy =
    quoteTarget?.inspectionFeePolicy === "CREDIT_FULL";

  const [surveyReport, setSurveyReport] = React.useState<BookingDetailDto | null>(null);
  const surveyBookingId = quoteTarget?.diagnosticBookingId ?? "";
  const inspection = useQuery({
    queryKey: bookingPaymentKey(organizationId, surveyBookingId),
    queryFn: () => orgOpsHttpApi.getBookingPayments(organizationId, surveyBookingId),
    enabled: Boolean(surveyBookingId),
  });
  const confirmedFee = inspection.data ? inspection.data.collected - inspection.data.refunded : 0;
  const preview = calculateQuotationPreview(lines, confirmedFee, applyCreditByPolicy);
  const catalog = useQuery({
    queryKey: ["quotation-catalog-reference", organizationId, quoteTarget?.serviceOfferingId],
    queryFn: () => orgOpsHttpApi.getQuotationCatalogReference(organizationId, quoteTarget!.serviceOfferingId!),
    enabled: Boolean(quoteTarget?.serviceOfferingId),
  });
  const referencePrice = catalog.data?.providerId === organizationId ? catalog.data.basePrice : 0;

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
      setQuotationNotes("");
      setSupersedeReason("");
      setRevisionReason("");
      setValidHours(DEFAULT_QUOTE_VALID_HOURS);
      setLines([createDraftLine(revised ? "MATERIAL" : "LABOR")]);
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

  const sendQuotationMutation = useMutation({
    mutationFn: async (
      vars:
        | {
            mode: "REVISE";
            repairBookingId: string;
            items: Omit<QuoteDraftLine, "id">[];
            revisionReason: string;
            validUntil: string;
          }
        | {
            mode: "ISSUE";
            requestId: string;
            items: Omit<QuoteDraftLine, "id">[];
            validUntil: string;
            applyInspectionFeeCredit: boolean;
            notes?: string;
            supersedeReason?: string;
          }
    ) => {
      if (vars.mode === "REVISE") {
        await orgOpsHttpApi.issueRevisedQuotation(
          organizationId,
          vars.repairBookingId,
          {
            items: vars.items,
            revisionReason: vars.revisionReason,
            validUntil: vars.validUntil,
          }
        );
        return vars;
      }
      await orgOpsHttpApi.issueQuotation(organizationId, vars.requestId, {
        items: vars.items,
        validUntil: vars.validUntil,
        applyInspectionFeeCredit: vars.applyInspectionFeeCredit,
        notes: vars.notes,
        supersedeReason: vars.supersedeReason,
      });
      return vars;
    },
    onSuccess: (vars) => {
      if (vars.mode === "REVISE") {
        toast.success("Đã gửi báo giá phát sinh chờ khách hàng duyệt");
        setRevisionReason("");
        setRevisedBookingTarget(null);
        reloadMutation.mutate();
        return;
      }
      setRequests((prev) =>
        prev.map((item) =>
          item.id === vars.requestId
            ? { ...item, status: "QUOTATION_SENT" }
            : item
        )
      );
      toast.success("Đã phát hành báo giá mới");
      setQuotationNotes("");
      setSupersedeReason("");
      setQuoteTarget(null);
      reloadMutation.mutate();
    },
    onError: (err, vars) => {
      toast.error(
        err instanceof Error
          ? err.message
          : vars.mode === "REVISE"
            ? "Không thể gửi báo giá phát sinh"
            : "Không thể gửi báo giá"
      );
    },
  });

  const saving =
    acceptMutation.isPending ||
    rejectMutation.isPending ||
    sendQuotationMutation.isPending;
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

  function handleSendQuotation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendQuotationMutation.isPending) return;
    if (surveyBookingId && !inspection.data) {
      toast.error("Cần tải số liệu thu phí khảo sát trước khi gửi báo giá.");
      return;
    }
    if (
      !lines.length ||
      lines.some(({ description, quantity, unitPrice }) =>
        !description.trim() || !Number.isSafeInteger(quantity) || quantity <= 0 ||
        !Number.isSafeInteger(unitPrice) || unitPrice < 0
      ) ||
      !Number.isSafeInteger(preview.itemsTotal)
    ) {
      toast.error("Kiểm tra mô tả, số lượng và đơn giá của từng hạng mục.");
      return;
    }
    const validLines = lines.map(({ type, description, quantity, unitPrice }) => ({
      type, description: description.trim(), quantity, unitPrice,
    }));
    const validUntil = quotationDeadline(validHours);

    if (revisedBookingTarget?.request.repairBookingId) {
      if (!revisionReason.trim()) {
        toast.error("Vui lòng nhập lý do phát sinh báo giá điều chỉnh");
        return;
      }
      sendQuotationMutation.mutate({
        mode: "REVISE",
        repairBookingId: revisedBookingTarget.request.repairBookingId,
        items: validLines,
        revisionReason: revisionReason.trim(),
        validUntil,
      });
      return;
    }

    if (!quoteTarget) return;
    if (preview.itemsTotal === 0 && !quotationNotes.trim()) {
      toast.error("Nhập lý do khi báo giá miễn phí.");
      return;
    }
    if (isRequote && !supersedeReason.trim()) {
      toast.error("Vui lòng nhập lý do phát hành lại báo giá");
      return;
    }
    sendQuotationMutation.mutate({
      mode: "ISSUE",
      requestId: quoteTarget.id,
      items: validLines,
      validUntil,
      applyInspectionFeeCredit: applyCreditByPolicy,
      notes: quotationNotes.trim() || undefined,
      supersedeReason: isRequote ? supersedeReason.trim() : undefined,
    });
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

      {/* Drawer lập báo giá ban đầu / báo giá phát sinh */}
      <FormDrawer
        open={Boolean(quoteTarget || revisedBookingTarget)}
        onClose={() => {
          setQuoteTarget(null);
          setRevisedBookingTarget(null);
        }}
        title={
          revisedBookingTarget
            ? `Lập báo giá phát sinh cho #${formatShortId(revisedBookingTarget.request.id)}`
            : `Lập báo giá cho yêu cầu #${formatShortId(quoteTarget?.id ?? "")}`
        }
        description={
          revisedBookingTarget
            ? "Báo giá phát sinh cần khách hàng phê duyệt trước khi hoàn tất lịch sửa chữa."
            : isRequote
              ? "Báo giá mới sẽ thay thế bản đã gửi."
              : undefined
        }
        isDirty={lines.some((l) => l.description.trim().length > 0)}
        saving={saving}
        submitLabel={
          revisedBookingTarget ? "Gửi báo giá phát sinh" : "Phát hành báo giá"
        }
        onSubmit={handleSendQuotation}
        size="lg"
      >
        {quoteTarget && surveyReport && (
          <FormSection title="Kết quả khảo sát">
            {surveyReport.workUpdates?.filter(({ kind, note }) => kind === "DIAGNOSED" && note?.trim())
              .slice(-1).map((update) => (
                <div key={update.id} className="space-y-2">
                  <p className="whitespace-pre-wrap break-words text-sm">{update.note}</p>
                  {update.evidence?.filter(({ signedUrl }) => signedUrl).map((photo, index) => (
                    <a key={photo.id} href={photo.signedUrl!} target="_blank" rel="noreferrer" className="mr-3 text-sm underline">
                      Xem minh chứng {index + 1}
                    </a>
                  ))}
                </div>
              ))}
          </FormSection>
        )}
        {surveyBookingId && inspection.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            Chưa tải được số liệu thu phí khảo sát.
            <Button type="button" variant="outline" size="sm" onClick={() => void inspection.refetch()}>Tải lại</Button>
          </div>
        )}
        <FormSection
          title="Hạng mục công việc & Vật tư"
          description={
            revisedBookingTarget
              ? "Chỉ liệt kê phần nhân công hoặc vật tư phát sinh thêm."
              : applyCreditByPolicy
                ? "Phí khảo sát chỉ được khấu trừ sau khi khoản thu được xác nhận."
                : quoteTarget?.inspectionFeePolicy === "NON_CREDITABLE"
                  ? "Phí khảo sát được tính riêng."
                  : undefined
          }
        >
          {revisedBookingTarget ? (
            <FormField
              label="Lý do phát sinh"
              htmlFor="q-revision-reason"
              required
            >
              <Input
                id="q-revision-reason"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="VD: Phát hiện hỏng tụ khởi động cần thay mới"
              />
            </FormField>
          ) : isRequote ? (
            <FormField
              label="Lý do phát hành lại báo giá"
              htmlFor="q-supersede-reason"
              required
            >
              <Input
                id="q-supersede-reason"
                value={supersedeReason}
                onChange={(e) => setSupersedeReason(e.target.value)}
                placeholder="VD: Điều chỉnh vật tư sau khi kiểm tra lại bo mạch"
              />
            </FormField>
          ) : null}

          <FormField
            label="Hiệu lực báo giá (12h – 7 ngày)"
            htmlFor="q-valid-hours"
          >
            <NativeSelect
              id="q-valid-hours"
              value={validHours}
              onChange={(e) => setValidHours(e.target.value)}
            >
              <NativeSelectOption value="12">12 giờ</NativeSelectOption>
              <NativeSelectOption value="24">24 giờ</NativeSelectOption>
              <NativeSelectOption value="48">48 giờ (Mặc định)</NativeSelectOption>
              <NativeSelectOption value="72">3 ngày</NativeSelectOption>
              <NativeSelectOption value="168">7 ngày</NativeSelectOption>
            </NativeSelect>
          </FormField>

          {lines.map((line, idx) => (
            <div
              key={line.id}
              className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <FormField label="Loại" htmlFor={`q-type-${line.id}`}>
                  <NativeSelect
                    id={`q-type-${line.id}`}
                    value={line.type}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = {
                        ...line,
                        type: e.target.value as QuoteDraftLine["type"],
                      };
                      setLines(next);
                    }}
                    className="text-xs"
                  >
                    <NativeSelectOption value="LABOR">
                      Nhân công
                    </NativeSelectOption>
                    <NativeSelectOption value="MATERIAL">
                      Vật tư
                    </NativeSelectOption>
                    <NativeSelectOption value="OTHER">Khác</NativeSelectOption>
                  </NativeSelect>
                </FormField>
              </div>
              <div className="sm:col-span-4">
                <FormField
                  label="Mô tả"
                  htmlFor={`q-desc-${line.id}`}
                  required
                >
                  <Input
                    id={`q-desc-${line.id}`}
                    value={line.description}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...line, description: e.target.value };
                      setLines(next);
                    }}
                    placeholder="VD: Thay ống đồng / nạp gas"
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField label="Số lượng" htmlFor={`q-qty-${line.id}`} required>
                  <Input
                    id={`q-qty-${line.id}`}
                    type="number"
                    min={1}
                    value={Number.isNaN(line.quantity) ? "" : line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = {
                        ...line,
                        quantity: e.target.valueAsNumber,
                      };
                      setLines(next);
                    }}
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField
                  label="Đơn giá"
                  htmlFor={`q-price-${line.id}`}
                  required
                >
                  <Input
                    id={`q-price-${line.id}`}
                    type="number"
                    min={0}
                    value={Number.isNaN(line.unitPrice) ? "" : line.unitPrice}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = {
                        ...line,
                        unitPrice: e.target.valueAsNumber,
                      };
                      setLines(next);
                    }}
                  />
                </FormField>
              </div>
              <div className="flex items-end justify-end sm:col-span-1">
                {lines.length > 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Xóa dòng báo giá"
                    onClick={() =>
                      setLines(lines.filter((item) => item.id !== line.id))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
              <p className="text-right text-xs text-muted-foreground sm:col-span-12">
                Thành tiền <span className="font-medium tabular-nums text-foreground">
                  {Number.isFinite(line.quantity * line.unitPrice) ? formatVnd(line.quantity * line.unitPrice) : "—"}
                </span>
              </p>
            </div>
          ))}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setLines([...lines, createDraftLine("MATERIAL")])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm dòng báo giá
          </Button>
        </FormSection>

        {quoteTarget && (
          <FormSection title="Ghi chú gửi khách">
            <FormField label={preview.itemsTotal === 0 ? "Lý do miễn phí" : "Ghi chú báo giá"}
              htmlFor="quotation-notes" required={preview.itemsTotal === 0}>
              <Textarea id="quotation-notes" maxLength={500} value={quotationNotes}
                required={preview.itemsTotal === 0}
                onChange={(event) => setQuotationNotes(event.target.value)} />
            </FormField>
          </FormSection>
        )}
        <FormSection title={revisedBookingTarget ? "Chi phí phát sinh" : "Tổng tiền"}>
          <dl className="space-y-2 text-sm">
            {revisedBookingTarget && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Giá đang áp dụng</dt>
                <dd className="tabular-nums">{formatVnd(revisedBookingTarget.agreedPrice)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {revisedBookingTarget ? "Chi phí phát sinh" : "Tổng giá các hạng mục"}
              </dt>
              <dd className="font-semibold tabular-nums">{formatVnd(preview.itemsTotal)}</dd>
            </div>
            {quoteTarget && (
              <>
                {referencePrice > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt>Giá danh mục tham khảo</dt>
                    <dd>{formatVnd(referencePrice)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt>Phí khảo sát niêm yết</dt>
                  <dd>{formatVnd(quoteTarget.inspectionFee)}</dd>
                </div>
                {quoteTarget.inspectionFee > 0 && (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt>Thanh toán phí khảo sát</dt>
                      <dd>{inspection.isPending ? "Đang tải" : inspection.isError ? "Chưa tải được" : confirmedFee > 0 ? formatVnd(confirmedFee) : "Chưa có xác nhận"}</dd>
                    </div>
                    {surveyBookingId && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPaymentBookingId(surveyBookingId)}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Ghi nhận thu phí khảo sát
                        </Button>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt>Chính sách phí</dt>
                      <dd>{applyCreditByPolicy ? "Khấu trừ khi xác nhận đã thu" : "Tính riêng"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Khấu trừ phí khảo sát</dt>
                      <dd>{formatVnd(preview.inspectionFeeCredit)}</dd>
                    </div>
                  </>
                )}
                <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
                  <dt>Còn phải thanh toán cho lịch sửa</dt>
                  <dd>{formatVnd(preview.totalDueAfterCredit)}</dd>
                </div>
                {inspection.data && (
                  <div className="flex justify-between gap-3">
                    <dt>Tổng đã ghi nhận</dt>
                    <dd>{formatVnd(preview.totalDueAfterCredit + confirmedFee)}</dd>
                  </div>
                )}
              </>
            )}
            {revisedBookingTarget && (
              <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
                <dt>Giá dự kiến sau khi khách duyệt</dt>
                <dd>{formatVnd(revisedBookingTarget.agreedPrice + preview.itemsTotal)}</dd>
              </div>
            )}
          </dl>
        </FormSection>
      </FormDrawer>

      {paymentBookingId && (
        <OrgBookingPaymentsDrawer
          key={paymentBookingId}
          organizationId={organizationId}
          bookingId={paymentBookingId}
          onClose={() => {
            const closedId = paymentBookingId;
            setPaymentBookingId(null);
            if (closedId && closedId === surveyBookingId) {
              void inspection.refetch();
            }
            reloadMutation.mutate();
          }}
        />
      )}
    </div>
  );
}
