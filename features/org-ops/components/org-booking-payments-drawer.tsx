"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormDrawer, FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { formatDate, formatVnd } from "@/shared/lib/utils";
import { bookingPaymentKey, orgOpsHttpApi, type RecordBookingPayment } from "../api/org-ops.http";

const PAYMENT_CLOSED_STATUSES = new Set(["CANCELLED", "CUSTOMER_NO_SHOW", "CLOSED_UNRESOLVED"]);

export function OrgBookingPaymentsDrawer({ organizationId, bookingId, bookingStatus, onClose }: {
  organizationId: string;
  bookingId: string;
  bookingStatus?: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const key = bookingPaymentKey(organizationId, bookingId);
  const query = useQuery({ queryKey: key, queryFn: () => orgOpsHttpApi.getBookingPayments(organizationId, bookingId) });
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<RecordBookingPayment["method"]>("CASH");
  const [reference, setReference] = useState("");
  const [refundOf, setRefundOf] = useState("");
  const [operationId, setOperationId] = useState("");
  const [formError, setFormError] = useState("");
  const mutation = useMutation({
    mutationFn: (input: RecordBookingPayment) => orgOpsHttpApi.recordBookingPayment(organizationId, bookingId, input),
    onSuccess: (next) => {
      client.setQueryData(key, next);
      setAmount("");
      setReference("");
      setRefundOf("");
      setOperationId("");
      setFormError("");
    },
  });
  const summary = query.data;
  const collections = summary?.entries.filter((entry) => !entry.refundOf) ?? [];
  const canCollect = !PAYMENT_CLOSED_STATUSES.has(bookingStatus ?? "") && (summary?.outstanding ?? 0) > 0;
  const editable = summary?.canRecord === true && (canCollect || collections.length > 0);
  const effectiveRefundOf = refundOf || (!canCollect && collections.length > 0 ? collections[0].id : "");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || mutation.isPending) return;
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value <= 0 || (!effectiveRefundOf && value > summary.outstanding)) {
      setFormError("Nhập số tiền hợp lệ trong giới hạn còn lại.");
      return;
    }
    if (effectiveRefundOf && !reference.trim()) {
      setFormError("Nhập lý do hoặc mã giao dịch hoàn tiền.");
      return;
    }
    const operation = operationId || crypto.randomUUID();
    setOperationId(operation);
    setFormError("");
    mutation.mutate({ operationId: operation, amount: value, method, reference: reference.trim() || null, refundOf: effectiveRefundOf || undefined });
  }

  return (
    <FormDrawer open onClose={() => { if (!mutation.isPending) onClose(); }}
      title="Thanh toán trực tiếp" description="Ghi nhận tiền mặt hoặc chuyển khoản do đơn vị xác nhận."
      saving={mutation.isPending} submitLabel={effectiveRefundOf ? "Ghi nhận hoàn tiền" : "Ghi nhận khoản thu"}
      onSubmit={editable ? submit : undefined}>
      {query.isPending && <p role="status">Đang tải thanh toán…</p>}
      {query.isError && <p role="alert">Không tải được thanh toán. <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>Tải lại</Button></p>}
      {summary && (
        <>
          <FormSection title={summary.purpose === "DIAGNOSTIC" ? "Phí khảo sát" : "Chi phí dịch vụ"}>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm tabular-nums">
              <dt>Chi phí của lịch</dt><dd>{formatVnd(summary.expected)}</dd>
              <dt>Đã ghi nhận thu</dt><dd>{formatVnd(summary.collected)}</dd>
              {summary.refunded > 0 && <><dt>Đã hoàn tiền</dt><dd>{formatVnd(summary.refunded)}</dd></>}
              <dt className="font-semibold">Còn phải thu</dt><dd className="font-semibold">{formatVnd(summary.outstanding)}</dd>
            </dl>
          </FormSection>
          {editable && (
            <FormSection title="Ghi nhận giao dịch">
              {collections.length > 0 && (
                <FormField label="Giao dịch" htmlFor="booking-payment-kind">
                  <NativeSelect id="booking-payment-kind" value={effectiveRefundOf} onChange={(e) => { setRefundOf(e.target.value); setOperationId(""); }}>
                    {canCollect && <NativeSelectOption value="">Thu tiền</NativeSelectOption>}
                    {collections.map((entry) => <NativeSelectOption key={entry.id} value={entry.id}>Hoàn khoản {formatVnd(entry.amount)} · {formatDate(entry.confirmedAt)}</NativeSelectOption>)}
                  </NativeSelect>
                </FormField>
              )}
              <FormField label="Số tiền (VND)" htmlFor="booking-payment-amount" required>
                <Input id="booking-payment-amount" type="number" min={1} step={1} required value={amount}
                  onChange={(e) => { setAmount(e.target.value); setOperationId(""); }} />
              </FormField>
              <FormField label="Phương thức" htmlFor="booking-payment-method">
                <NativeSelect id="booking-payment-method" value={method} onChange={(e) => {
                  setMethod(e.target.value === "BANK_TRANSFER" ? "BANK_TRANSFER" : "CASH");
                  setOperationId("");
                }}>
                  <NativeSelectOption value="CASH">Tiền mặt</NativeSelectOption>
                  <NativeSelectOption value="BANK_TRANSFER">Chuyển khoản</NativeSelectOption>
                </NativeSelect>
              </FormField>
              <FormField label="Mã giao dịch hoặc ghi chú" htmlFor="booking-payment-reference" required={Boolean(effectiveRefundOf)}>
                <Input id="booking-payment-reference" maxLength={160} value={reference} required={Boolean(effectiveRefundOf)}
                  onChange={(e) => { setReference(e.target.value); setOperationId(""); }} />
              </FormField>
              {(formError || mutation.error) && (
                <p role="alert" className="text-sm text-destructive">{formError || mutation.error?.message}</p>
              )}
            </FormSection>
          )}
          <FormSection title="Lịch sử thanh toán">
            {summary.entries.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có giao dịch được ghi nhận.</p> : (
              <ul className="divide-y text-sm">
                {summary.entries.map((entry) => (
                  <li key={entry.id} className="py-2">
                    <p className="flex flex-wrap justify-between gap-x-3"><span>{entry.refundOf ? "Hoàn tiền" : "Thu tiền"} · {entry.method === "CASH" ? "Tiền mặt" : "Chuyển khoản"}</span><strong>{formatVnd(entry.amount)}</strong></p>
                    <p className="wrap-break-word text-muted-foreground">{formatDate(entry.confirmedAt)}{entry.reference ? ` · ${entry.reference}` : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </FormSection>
        </>
      )}
    </FormDrawer>
  );
}
