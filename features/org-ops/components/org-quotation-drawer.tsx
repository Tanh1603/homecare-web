"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { OrgServiceRequestItem } from "../api/org-ops.adapter";
import { bookingPaymentKey, orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { Button } from "@/shared/ui/button";
import { FormDrawer, FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Textarea } from "@/shared/ui/textarea";
import { formatShortId, formatVnd } from "@/shared/lib/utils";

const DEFAULT_QUOTE_VALID_HOURS = "48";
export const REVISED_QUOTE_BOOKING_STATUSES = new Set([
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING_FOR_PARTS",
]);

export function canIssueRevisedQuotation(booking: {
  status: string;
  purpose?: string | null;
}): boolean {
  if (booking.purpose === "DIAGNOSTIC") return false;
  return REVISED_QUOTE_BOOKING_STATUSES.has(booking.status);
}

const SURVEY_BOOKING_STATUSES = new Set([
  "COMPLETED",
  "IN_PROGRESS",
  "WAITING_FOR_PARTS",
  "COMPLETED_PENDING_ACCEPTANCE",
  "ACCEPTED",
]);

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

export function OrgQuotationDrawer({
  organizationId,
  quoteTarget,
  revisedBookingTarget,
  surveyReport,
  onClose,
  onOpenPayment,
  onIssued,
}: {
  organizationId: string;
  quoteTarget: OrgServiceRequestItem | null;
  revisedBookingTarget: { request: OrgServiceRequestItem; agreedPrice: number } | null;
  surveyReport: BookingDetailDto | null;
  onClose: () => void;
  onOpenPayment: (bookingId: string) => void;
  onIssued: (vars: { mode: "ISSUE" | "REVISE"; requestId?: string }) => void;
}) {
  const [lines, setLines] = React.useState<QuoteDraftLine[]>(() =>
    quoteTarget || revisedBookingTarget
      ? [createDraftLine(revisedBookingTarget ? "MATERIAL" : "LABOR")]
      : []
  );
  const [quotationNotes, setQuotationNotes] = React.useState("");
  const [supersedeReason, setSupersedeReason] = React.useState("");
  const [revisionReason, setRevisionReason] = React.useState("");
  const [validHours, setValidHours] = React.useState(DEFAULT_QUOTE_VALID_HOURS);

  const isRequote = quoteTarget?.status === "QUOTATION_SENT";
  const applyCreditByPolicy = quoteTarget?.inspectionFeePolicy === "CREDIT_FULL";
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
        onIssued({ mode: "REVISE" });
        return;
      }
      toast.success("Đã phát hành báo giá mới");
      setQuotationNotes("");
      setSupersedeReason("");
      onIssued({ mode: "ISSUE", requestId: vars.requestId });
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

  const hasDirtyDraft =
    lines.length > 1 ||
    lines.some(
      (l) =>
        l.description.trim().length > 0 ||
        l.quantity !== 1 ||
        Number.isFinite(l.unitPrice)
    ) ||
    validHours !== DEFAULT_QUOTE_VALID_HOURS ||
    quotationNotes.trim().length > 0 ||
    supersedeReason.trim().length > 0 ||
    revisionReason.trim().length > 0;

  return (
    <FormDrawer
      open={Boolean(quoteTarget || revisedBookingTarget)}
      onClose={onClose}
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
      isDirty={hasDirtyDraft}
      saving={sendQuotationMutation.isPending}
      submitLabel={
        revisedBookingTarget ? "Gửi báo giá phát sinh" : "Phát hành báo giá"
      }
      onSubmit={handleSendQuotation}
      size="xl"
    >
      {quoteTarget && surveyReport && (
        <FormSection title="Kết quả khảo sát">
          {surveyReport.workUpdates?.filter(({ kind, note }) => kind === "DIAGNOSED" && note?.trim())
            .slice(-1).map((update) => (
              <div key={update.id} className="space-y-2">
                <p className="whitespace-pre-wrap wrap-break-word text-sm">{update.note}</p>
                {update.evidence?.some(({ signedUrl }) => signedUrl) ? (
                  <div className="flex flex-wrap gap-2">
                    {update.evidence.filter(({ signedUrl }) => signedUrl).map((photo, index) => (
                      <a
                        key={photo.id}
                        href={photo.signedUrl!}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-primary underline-offset-2 hover:bg-muted hover:underline"
                      >
                        Xem minh chứng {index + 1}
                      </a>
                    ))}
                  </div>
                ) : null}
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

        <div className="space-y-3">
          {lines.map((line, idx) => {
            const lineTotal = line.quantity * line.unitPrice;
            return (
              <div
                key={line.id}
                className="space-y-3 rounded-lg border border-border bg-background p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Hạng mục #{idx + 1}
                  </span>
                  {lines.length > 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Xóa hạng mục ${idx + 1}`}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setLines(lines.filter((item) => item.id !== line.id))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="min-w-0 sm:col-span-4">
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
                  <div className="min-w-0 sm:col-span-8">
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
                </div>

                <div className="grid items-end gap-3 sm:grid-cols-12">
                  <div className="min-w-0 sm:col-span-3">
                    <FormField label="Số lượng" htmlFor={`q-qty-${line.id}`} required>
                      <Input
                        id={`q-qty-${line.id}`}
                        type="number"
                        min={1}
                        className="tabular-nums"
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
                  <div className="min-w-0 sm:col-span-5">
                    <FormField
                      label="Đơn giá (VNĐ)"
                      htmlFor={`q-price-${line.id}`}
                      required
                    >
                      <Input
                        id={`q-price-${line.id}`}
                        type="number"
                        min={0}
                        placeholder="0"
                        className="tabular-nums"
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
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/35 px-3 py-2 sm:col-span-4 sm:flex-col sm:items-end sm:justify-center sm:gap-0.5 sm:py-1.5">
                    <span className="text-xs text-muted-foreground">Thành tiền</span>
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {Number.isFinite(lineTotal) && lineTotal >= 0
                        ? formatVnd(lineTotal)
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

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
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">Giá đang áp dụng</dt>
              <dd className="shrink-0 text-right tabular-nums">{formatVnd(revisedBookingTarget.agreedPrice)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">
              {revisedBookingTarget ? "Chi phí phát sinh" : "Tổng giá các hạng mục"}
            </dt>
            <dd className="shrink-0 text-right font-semibold tabular-nums">{formatVnd(preview.itemsTotal)}</dd>
          </div>
          {quoteTarget && (
            <>
              {referencePrice > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Giá danh mục tham khảo</dt>
                  <dd className="shrink-0 text-right tabular-nums">{formatVnd(referencePrice)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Phí khảo sát niêm yết</dt>
                <dd className="shrink-0 text-right tabular-nums">{formatVnd(quoteTarget.inspectionFee)}</dd>
              </div>
              {quoteTarget.inspectionFee > 0 && (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted-foreground">Thanh toán phí khảo sát</dt>
                    <dd className="shrink-0 text-right tabular-nums">
                      {inspection.isPending
                        ? "Đang tải"
                        : inspection.isError
                          ? "Chưa tải được"
                          : confirmedFee > 0
                            ? formatVnd(confirmedFee)
                            : "Chưa có xác nhận"}
                    </dd>
                  </div>
                  {surveyBookingId && (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenPayment(surveyBookingId)}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Ghi nhận thu phí khảo sát
                      </Button>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted-foreground">Chính sách phí</dt>
                    <dd className="shrink-0 text-right">
                      {applyCreditByPolicy ? "Khấu trừ khi xác nhận đã thu" : "Tính riêng"}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted-foreground">Khấu trừ phí khảo sát</dt>
                    <dd className="shrink-0 text-right tabular-nums">{formatVnd(preview.inspectionFeeCredit)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2 font-semibold">
                <dt>Còn phải thanh toán cho lịch sửa</dt>
                <dd className="shrink-0 text-right tabular-nums text-primary">{formatVnd(preview.totalDueAfterCredit)}</dd>
              </div>
              {inspection.data && (
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Tổng đã ghi nhận</dt>
                  <dd className="shrink-0 text-right tabular-nums">{formatVnd(preview.totalDueAfterCredit + confirmedFee)}</dd>
                </div>
              )}
            </>
          )}
          {revisedBookingTarget && (
            <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2 font-semibold">
              <dt>Giá dự kiến sau khi khách duyệt</dt>
              <dd className="shrink-0 text-right tabular-nums text-primary">
                {formatVnd(revisedBookingTarget.agreedPrice + preview.itemsTotal)}
              </dd>
            </div>
          )}
        </dl>
      </FormSection>
    </FormDrawer>
  );
}
