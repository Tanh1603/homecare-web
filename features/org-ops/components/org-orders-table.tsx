"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote, Eye, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { toast } from "sonner";
import type { OrgOrderItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { ContextInspector } from "@/shared/ui/context-inspector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { StatusBadge } from "@/shared/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { formatShortId, formatVnd } from "@/shared/lib/utils";
import { useIsMobile } from "@/shared/hooks/use-mobile";

export function OrgOrdersTable({
  organizationId,
  initialOrders,
}: {
  organizationId: string;
  initialOrders: OrgOrderItem[];
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [orders, setOrders] = React.useState<OrgOrderItem[]>(initialOrders);
  const [selectedOrder, setSelectedOrder] =
    React.useState<OrgOrderItem | null>(null);
  const [busyLineId, setBusyLineId] = React.useState<string | null>(null);
  const [busyOrderAction, setBusyOrderAction] = React.useState(false);
  const [failedReturnOrder, setFailedReturnOrder] =
    React.useState<OrgOrderItem | null>(null);
  const [failedCondition, setFailedCondition] = React.useState<
    "RESELLABLE" | "DAMAGED"
  >("RESELLABLE");
  const [failedReason, setFailedReason] = React.useState("");
  const [partialQtyByLine, setPartialQtyByLine] = React.useState<
    Record<string, string>
  >({});

  function mergeUpdatedOrder(orderId: string, updated: OrgOrderItem) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o))
    );
    setSelectedOrder((prev) =>
      prev && prev.id === orderId ? { ...prev, ...updated } : prev
    );
  }

  async function handleDispatchCod(orderId: string) {
    setBusyOrderAction(true);
    try {
      const updated = await orgOpsHttpApi.dispatchCodOrder(
        organizationId,
        orderId
      );
      mergeUpdatedOrder(orderId, updated);
      toast.success("Đã xuất hàng cho đơn COD");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xuất hàng đơn COD"
      );
    } finally {
      setBusyOrderAction(false);
    }
  }

  async function handleDeliverCod(order: OrgOrderItem) {
    setBusyOrderAction(true);
    try {
      const updated = await orgOpsHttpApi.deliverCodOrder(
        organizationId,
        order.id,
        { collectedAmount: order.totalAmount }
      );
      mergeUpdatedOrder(order.id, updated);
      toast.success("Đã xác nhận giao đủ hàng & thu đủ tiền COD");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xác nhận giao & thu COD"
      );
    } finally {
      setBusyOrderAction(false);
    }
  }

  async function handleFailedDeliveryReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!failedReturnOrder) return;
    setBusyOrderAction(true);
    try {
      const updated = await orgOpsHttpApi.recordCodDeliveryFailedReturn(
        organizationId,
        failedReturnOrder.id,
        { condition: failedCondition, reason: failedReason }
      );
      mergeUpdatedOrder(failedReturnOrder.id, updated);
      toast.success("Đã ghi nhận giao thất bại & nhận hàng hoàn");
      setFailedReturnOrder(null);
      setFailedReason("");
      setFailedCondition("RESELLABLE");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể ghi nhận giao thất bại"
      );
    } finally {
      setBusyOrderAction(false);
    }
  }

  async function handleFulfill(
    orderId: string,
    lineId: string,
    quantity?: number
  ) {
    setBusyLineId(lineId);
    try {
      const updated = await orgOpsHttpApi.fulfillOrderLine(
        organizationId,
        orderId,
        lineId,
        quantity
      );
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o))
      );
      setSelectedOrder((prev) =>
        prev && prev.id === orderId ? { ...prev, ...updated } : prev
      );
      setPartialQtyByLine((prev) => {
        if (!(lineId in prev)) return prev;
        const next = { ...prev };
        delete next[lineId];
        return next;
      });
      toast.success("Đã cập nhật giao hàng cho dòng sản phẩm");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xác nhận giao hàng"
      );
    } finally {
      setBusyLineId(null);
    }
  }

  return (
    <>
      {isMobile ? (
        <div className="space-y-3" data-testid="orders-mobile-cards">
          {orders.map((o) => (
            <Card key={o.id} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground tabular-nums">
                    #{formatShortId(o.id)}
                  </p>
                  <p className="truncate font-semibold text-foreground">
                    {o.buyerName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {o.productName} · SL <span className="tabular-nums">{o.quantity}</span>
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatVnd(o.totalAmount)}
                  </span>
                  <Badge
                    variant={o.paymentMethod === "COD" ? "outline" : "secondary"}
                  >
                    {o.paymentMethod === "COD" ? "COD" : "VNPAY"}
                  </Badge>
                  {o.paymentStatus ? <StatusBadge status={o.paymentStatus} /> : null}
                  <Badge variant={o.warrantyActivated ? "success" : "secondary"}>
                    {o.warrantyActivated ? "Đã kích hoạt BH" : "Chưa kích hoạt BH"}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedOrder(o)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Chi tiết
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mã đơn</TableHead>
              <TableHead>Khách hàng</TableHead>
              <TableHead>Sản phẩm</TableHead>
              <TableHead>SL</TableHead>
              <TableHead>Thành tiền</TableHead>
              <TableHead>Thanh toán</TableHead>
              <TableHead>Bảo hành</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="text-right">Chi tiết</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="font-mono text-xs" title={o.id}>
                  #{formatShortId(o.id)}
                </TableCell>
                <TableCell className="font-medium">{o.buyerName}</TableCell>
                <TableCell>{o.productName}</TableCell>
                <TableCell>{o.quantity}</TableCell>
                <TableCell>{formatVnd(o.totalAmount)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        o.paymentMethod === "COD" ? "outline" : "secondary"
                      }
                    >
                      {o.paymentMethod === "COD" ? "COD" : "VNPAY"}
                    </Badge>
                    {o.paymentStatus ? (
                      <StatusBadge status={o.paymentStatus} />
                    ) : (
                      "—"
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={o.warrantyActivated ? "success" : "secondary"}
                  >
                    {o.warrantyActivated ? "Đã kích hoạt" : "Chưa kích hoạt"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <StatusBadge status={o.status} />
                </TableCell>
                <TableCell className="w-[1%] whitespace-nowrap text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedOrder(o)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Chi tiết
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      )}

      <ContextInspector
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Chi tiết đơn hàng #${formatShortId(selectedOrder?.id ?? "")}`}
        subtitle="Danh sách dòng sản phẩm và trạng thái xác nhận giao hàng."
        className="max-w-xl"
      >
        {selectedOrder ? (
          <div className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-xs text-muted-foreground">
                  Khách hàng
                </span>
                <p className="font-medium">{selectedOrder.buyerName}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">
                  Địa chỉ giao hàng
                </span>
                <div className="mt-1 rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
                  <p className="font-medium text-foreground">
                    {selectedOrder.shippingAddress ?? "—"}
                  </p>
                  {selectedOrder.shippingAddressSnapshot ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {[
                          selectedOrder.shippingAddressSnapshot.recipientName,
                          selectedOrder.shippingAddressSnapshot.phoneNumber,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {selectedOrder.shippingAddressSnapshot.wardName ||
                      selectedOrder.shippingAddressSnapshot.provinceName ? (
                        <span className="inline-flex items-center rounded-md border border-border/60 bg-background px-2 py-0.5 text-xs">
                          {[
                            selectedOrder.shippingAddressSnapshot.wardName,
                            selectedOrder.shippingAddressSnapshot.provinceName,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {selectedOrder.paymentMethod === "COD" ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Badge variant="outline">COD</Badge>
                    <span>
                      Tổng thu: {formatVnd(selectedOrder.totalAmount)}
                    </span>
                  </div>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                {selectedOrder.status === "CONFIRMED" &&
                selectedOrder.paymentStatus === "UNPAID" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {!selectedOrder.dispatchedAt ? (
                      <Button
                        size="sm"
                        disabled={busyOrderAction}
                        onClick={() => handleDispatchCod(selectedOrder.id)}
                      >
                        <Truck className="h-3.5 w-3.5" />
                        Xuất hàng (COD)
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          disabled={busyOrderAction}
                          onClick={() => handleDeliverCod(selectedOrder)}
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          Giao đủ & Thu COD
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyOrderAction}
                          onClick={() => {
                            setFailedReturnOrder(selectedOrder);
                            setFailedCondition("RESELLABLE");
                            setFailedReason("");
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Giao thất bại (Nhận hoàn)
                        </Button>
                      </>
                    )}
                  </div>
                ) : selectedOrder.codCollectedAt ? (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <PackageCheck className="h-3.5 w-3.5 text-primary" />
                    Đã giao đủ & thu {formatVnd(selectedOrder.codCollectedAmount ?? selectedOrder.totalAmount)}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>SL</TableHead>
                    <TableHead>Đơn giá</TableHead>
                    <TableHead>Giao hàng</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedOrder.lines.map((line) => {
                    const remaining = Math.max(
                      0,
                      line.quantity - (line.deliveredQuantity ?? 0)
                    );
                    const canFulfill =
                      selectedOrder.paymentMethod !== "COD" &&
                      selectedOrder.paymentStatus === "PAID" &&
                      remaining > 0 &&
                      line.fulfillmentStatus !== "DELIVERED" &&
                      line.fulfillmentStatus !== "RETURNED";
                    const selectedQty = Number(
                      partialQtyByLine[line.id] ?? String(remaining)
                    );
                    const isValidPartialQty =
                      remaining <= 1 ||
                      (Number.isInteger(selectedQty) &&
                        selectedQty >= 1 &&
                        selectedQty <= remaining);
                    return (
                      <TableRow key={line.id}>
                        <TableCell className="font-medium">
                          {line.productName}
                        </TableCell>
                        <TableCell>
                          {line.deliveredQuantity ?? 0}/{line.quantity}
                        </TableCell>
                        <TableCell>{formatVnd(line.unitPrice)}</TableCell>
                        <TableCell>
                          <StatusBadge status={line.fulfillmentStatus} />
                        </TableCell>
                        <TableCell className="text-right">
                          {canFulfill ? (
                            <div className="inline-flex items-center gap-1.5">
                              {remaining > 1 ? (
                                <input
                                  type="number"
                                  min={1}
                                  max={remaining}
                                  aria-label={`Số lượng giao cho ${line.productName}`}
                                  value={partialQtyByLine[line.id] ?? String(remaining)}
                                  onChange={(e) =>
                                    setPartialQtyByLine((prev) => ({
                                      ...prev,
                                      [line.id]: e.target.value,
                                    }))
                                  }
                                  className="h-8 w-14 rounded-md border border-input bg-background px-2 text-center text-xs"
                                />
                              ) : null}
                              <Button
                                size="sm"
                                disabled={
                                  busyLineId === line.id || !isValidPartialQty
                                }
                                onClick={() =>
                                  handleFulfill(
                                    selectedOrder.id,
                                    line.id,
                                    remaining > 1 ? selectedQty : undefined
                                  )
                                }
                              >
                                <Truck className="h-3.5 w-3.5" />
                                {busyLineId === line.id
                                  ? "Đang xử lý..."
                                  : remaining > 1
                                    ? "Giao đợt này"
                                    : "Xác nhận đã giao"}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : null}
      </ContextInspector>

      <Dialog
        open={Boolean(failedReturnOrder)}
        onOpenChange={(open) => {
          if (!open) setFailedReturnOrder(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ghi nhận giao COD thất bại & nhận hàng hoàn</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleFailedDeliveryReturn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cod-failed-condition">Tình trạng hàng hoàn về</Label>
              <NativeSelect
                id="cod-failed-condition"
                value={failedCondition}
                onChange={(e) =>
                  setFailedCondition(
                    e.target.value as "RESELLABLE" | "DAMAGED"
                  )
                }
              >
                <option value="RESELLABLE">
                  RESELLABLE — Còn nguyên vẹn (cộng lại tồn kho)
                </option>
                <option value="DAMAGED">
                  DAMAGED — Hư hỏng (không cộng lại tồn kho)
                </option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cod-failed-reason">Lý do giao thất bại</Label>
              <Input
                id="cod-failed-reason"
                value={failedReason}
                onChange={(e) => setFailedReason(e.target.value)}
                placeholder="VD: Khách không nghe máy / từ chối nhận..."
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFailedReturnOrder(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={busyOrderAction}
              >
                {busyOrderAction ? "Đang xử lý..." : "Xác nhận nhận hoàn"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
