"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  Hand,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { OrganizationMemberRole } from "@/features/organizations/contracts/organization";
import { uploadMediaFile } from "@/shared/api/media-upload";
import type { OrgReturnItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { StatusBadge } from "@/shared/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { formatDateTime, formatShortId } from "@/shared/lib/utils";
import { useIsMobile } from "@/shared/hooks/use-mobile";

export function OrgReturnsTable({
  organizationId,
  currentUserRole,
  initialReturns,
}: {
  organizationId: string;
  currentUserRole?: OrganizationMemberRole;
  initialReturns: OrgReturnItem[];
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const isOwner =
    currentUserRole === "ORG_OWNER" || currentUserRole === "OWNER";
  const [rows, setRows] = React.useState<OrgReturnItem[]>(initialReturns);
  const [target, setTarget] = React.useState<{
    item: OrgReturnItem;
    action: "APPROVE" | "REJECT";
  } | null>(null);
  const [note, setNote] = React.useState("");

  const [refundTarget, setRefundTarget] = React.useState<OrgReturnItem | null>(
    null
  );
  const [refundRef, setRefundRef] = React.useState("");
  const [refundNote, setRefundNote] = React.useState("");
  const [refundMethod, setRefundMethod] = React.useState<
    "BANK_TRANSFER" | "CASH"
  >("BANK_TRANSFER");
  const [proofMediaId, setProofMediaId] = React.useState<string | null>(null);
  const [proofFileName, setProofFileName] = React.useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = React.useState(false);

  const [receiveTarget, setReceiveTarget] =
    React.useState<OrgReturnItem | null>(null);
  const [receiveCondition, setReceiveCondition] = React.useState<
    "RESELLABLE" | "DAMAGED"
  >("RESELLABLE");
  const [inspectionNote, setInspectionNote] = React.useState("");

  const [takeoverTarget, setTakeoverTarget] =
    React.useState<OrgReturnItem | null>(null);
  const [statementChecked, setStatementChecked] = React.useState(false);
  const [takeoverNote, setTakeoverNote] = React.useState("");

  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusyId(target.item.id);
    try {
      const updated = await orgOpsHttpApi.resolveOrderReturn(
        organizationId,
        target.item.orderId,
        target.item.id,
        {
          action: target.action,
          resolutionNote: note,
        },
        target.item.version
      );
      setRows((prev) =>
        prev.map((r) => (r.id === target.item.id ? { ...r, ...updated } : r))
      );
      toast.success(
        target.action === "APPROVE"
          ? "Đã duyệt yêu cầu trả hàng"
          : "Đã từ chối yêu cầu trả hàng"
      );
      setTarget(null);
      setNote("");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xử lý yêu cầu trả hàng"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReceiveReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!receiveTarget) return;
    setBusyId(receiveTarget.id);
    try {
      const updated = await orgOpsHttpApi.receiveOrderReturn(
        organizationId,
        receiveTarget.orderId,
        receiveTarget.id,
        { condition: receiveCondition, inspectionNote },
        receiveTarget.version
      );
      setRows((prev) =>
        prev.map((r) => (r.id === receiveTarget.id ? { ...r, ...updated } : r))
      );
      toast.success("Đã ghi nhận nhận hàng hoàn & kiểm tra tình trạng");
      setReceiveTarget(null);
      setInspectionNote("");
      setReceiveCondition("RESELLABLE");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể ghi nhận nhận hàng hoàn"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleClaimManualRefund(r: OrgReturnItem) {
    setBusyId(r.id);
    try {
      const updated = await orgOpsHttpApi.claimManualRefund(
        organizationId,
        r.orderId,
        r.id,
        r.version
      );
      setRows((prev) =>
        prev.map((item) => (item.id === r.id ? { ...item, ...updated } : item))
      );
      toast.success("Đã nhận xử lý hoàn tiền thủ công");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể nhận xử lý hoàn tiền"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleTakeoverManualRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!takeoverTarget) return;
    setBusyId(takeoverTarget.id);
    try {
      const updated = await orgOpsHttpApi.takeoverManualRefund(
        organizationId,
        takeoverTarget.orderId,
        takeoverTarget.id,
        { statementChecked, note: takeoverNote },
        takeoverTarget.version
      );
      setRows((prev) =>
        prev.map((r) =>
          r.id === takeoverTarget.id ? { ...r, ...updated } : r
        )
      );
      toast.success("Đã tiếp quản xử lý hoàn tiền");
      setTakeoverTarget(null);
      setStatementChecked(false);
      setTakeoverNote("");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tiếp quản hoàn tiền"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleProofUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const uploaded = await uploadMediaFile({
        purpose: "PRIVATE_EVIDENCE",
        file,
        organizationId,
        scope: "org",
        documentType: "REFUND_PROOF",
      });
      if (!uploaded.mediaId) {
        throw new Error("Không nhận được mediaId chứng từ");
      }
      setProofMediaId(uploaded.mediaId);
      setProofFileName(uploaded.fileName || file.name);
      toast.success("Đã tải lên chứng từ hoàn tiền (PRIVATE_EVIDENCE)");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tải lên chứng từ"
      );
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleManualRefundConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setBusyId(refundTarget.id);
    try {
      const isClaimed = refundTarget.refundStatus === "PROCESSING_MANUAL";
      const input =
        isClaimed || proofMediaId
          ? {
              reference: refundRef,
              note: refundNote,
              refundMethod,
              proofMediaId: proofMediaId ?? undefined,
              claimVersion: refundTarget.claimVersion ?? undefined,
            }
          : refundNote.trim()
            ? { reference: refundRef, note: refundNote }
            : refundRef;
      const updated = await orgOpsHttpApi.confirmManualRefund(
        organizationId,
        refundTarget.orderId,
        refundTarget.id,
        input,
        refundTarget.version
      );
      setRows((prev) =>
        prev.map((r) => (r.id === refundTarget.id ? { ...r, ...updated } : r))
      );
      toast.success("Đã xác nhận hoàn tiền thủ công");
      setRefundTarget(null);
      setRefundRef("");
      setRefundNote("");
      setProofMediaId(null);
      setProofFileName(null);
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xác nhận hoàn tiền"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryRefund(r: OrgReturnItem) {
    setBusyId(r.id);
    try {
      const updated = await orgOpsHttpApi.retryRefund(
        organizationId,
        r.orderId,
        r.id,
        r.version
      );
      setRows((prev) =>
        prev.map((item) => (item.id === r.id ? { ...item, ...updated } : item))
      );
      toast.success("Đã gửi lại yêu cầu xử lý hoàn tiền");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể thử lại hoàn tiền"
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      {isMobile ? (
        <div className="space-y-3" data-testid="returns-mobile-cards">
          {rows.map((r) => {
            const isPending = r.status === "REQUESTED";
            const canReceive =
              r.status === "APPROVED" && r.returnType === "REFUND";
            const canManualRefund =
              isOwner &&
              (r.status === "APPROVED_PENDING_MANUAL_REFUND" ||
                r.status === "REFUND_FAILED");
            const isClaimed = r.refundStatus === "PROCESSING_MANUAL";
            const canRetry = r.status === "REFUND_FAILED";
            return (
              <Card key={r.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      #{formatShortId(r.id)} · Đơn #{formatShortId(r.orderId)}
                    </p>
                    <p className="font-semibold text-foreground">{r.buyerName}</p>
                    <p className="text-sm text-muted-foreground">
                      {r.productName} · SL <span className="tabular-nums">{r.quantity}</span>
                    </p>
                  </div>
                  <StatusBadge status={r.status} domain="return" />
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {r.reason}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(r.createdAt)}
                  </span>
                  {canReceive ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => {
                        setReceiveTarget(r);
                        setReceiveCondition("RESELLABLE");
                        setInspectionNote("");
                      }}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Nhận hàng hoàn
                    </Button>
                  ) : canManualRefund ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isClaimed ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => handleClaimManualRefund(r)}
                        >
                          <Hand className="h-3.5 w-3.5" />
                          Nhận xử lý
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => {
                            setTakeoverTarget(r);
                            setStatementChecked(false);
                            setTakeoverNote("");
                          }}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Tiếp quản
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === r.id}
                        onClick={() => {
                          setRefundTarget(r);
                          setRefundRef("");
                          setRefundNote("");
                          setRefundMethod("BANK_TRANSFER");
                          setProofMediaId(null);
                          setProofFileName(null);
                        }}
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Xác nhận hoàn tiền
                      </Button>
                    </div>
                  ) : isPending ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === r.id}
                        onClick={() => {
                          setTarget({ item: r, action: "APPROVE" });
                          setNote("");
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Duyệt
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === r.id}
                        className="text-destructive-text"
                        onClick={() => {
                          setTarget({ item: r, action: "REJECT" });
                          setNote("");
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Từ chối
                      </Button>
                    </div>
                  ) : canRetry ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => handleRetryRefund(r)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Thử lại hoàn tiền
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mã YC</TableHead>
              <TableHead>Đơn hàng</TableHead>
              <TableHead>Khách hàng</TableHead>
              <TableHead>Sản phẩm</TableHead>
              <TableHead>SL</TableHead>
              <TableHead>Loại</TableHead>
              <TableHead>Lý do</TableHead>
              <TableHead>Ngày tạo</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const isPending = r.status === "REQUESTED";
              const canReceive =
                r.status === "APPROVED" && r.returnType === "REFUND";
              const canManualRefund =
                isOwner &&
                (r.status === "APPROVED_PENDING_MANUAL_REFUND" ||
                  r.status === "REFUND_FAILED");
              const isClaimed = r.refundStatus === "PROCESSING_MANUAL";
              const canRetry = r.status === "REFUND_FAILED";
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs" title={r.id}>
                    #{formatShortId(r.id)}
                  </TableCell>
                  <TableCell className="font-mono text-xs" title={r.orderId}>
                    #{formatShortId(r.orderId)}
                  </TableCell>
                  <TableCell className="font-medium">{r.buyerName}</TableCell>
                  <TableCell>{r.productName}</TableCell>
                  <TableCell>{r.quantity}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{r.returnType}</Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {r.reason}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(r.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <StatusBadge status={r.status} domain="return" />
                      {r.refundReference ? (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {r.refundReference}
                        </span>
                      ) : null}
                      {isClaimed ? (
                        <Badge variant="outline" className="w-fit text-[10px]">
                          Đang xử lý (v{r.claimVersion ?? 1})
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="w-[1%] whitespace-nowrap text-right">
                    {!isPending && !canReceive && !canManualRefund && !canRetry ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <RowActionsMenu
                        ariaLabel={`Thao tác cho yêu cầu trả hàng #${formatShortId(r.id)}`}
                        disabled={busyId === r.id}
                        primaryAction={
                          canReceive
                            ? {
                                label: "Nhận hàng hoàn",
                                icon: PackageCheck,
                                onClick: () => {
                                  setReceiveTarget(r);
                                  setReceiveCondition("RESELLABLE");
                                  setInspectionNote("");
                                },
                              }
                            : canManualRefund
                              ? {
                                  label: "Xác nhận hoàn tiền",
                                  icon: Banknote,
                                  onClick: () => {
                                    setRefundTarget(r);
                                    setRefundRef("");
                                    setRefundNote("");
                                    setRefundMethod("BANK_TRANSFER");
                                    setProofMediaId(null);
                                    setProofFileName(null);
                                  },
                                }
                              : isPending
                                ? {
                                    label: "Duyệt",
                                    icon: CheckCircle2,
                                    onClick: () => {
                                      setTarget({ item: r, action: "APPROVE" });
                                      setNote("");
                                    },
                                  }
                                : null
                        }
                        groups={[
                          {
                            id: "actions",
                            items: [
                              {
                                id: "claim",
                                label: "Nhận xử lý hoàn tiền",
                                icon: Hand,
                                hidden: !canManualRefund || isClaimed,
                                onSelect: () => handleClaimManualRefund(r),
                              },
                              {
                                id: "takeover",
                                label: "Tiếp quản hoàn tiền",
                                icon: ShieldAlert,
                                hidden: !canManualRefund || !isClaimed,
                                onSelect: () => {
                                  setTakeoverTarget(r);
                                  setStatementChecked(false);
                                  setTakeoverNote("");
                                },
                              },
                              {
                                id: "retry",
                                label: "Thử lại hoàn tiền",
                                icon: RefreshCw,
                                hidden: !canRetry,
                                onSelect: () => handleRetryRefund(r),
                              },
                            ],
                          },
                          {
                            id: "danger",
                            items: [
                              {
                                id: "reject",
                                label: "Từ chối yêu cầu",
                                icon: XCircle,
                                destructive: true,
                                hidden: !isPending,
                                onSelect: () => {
                                  setTarget({ item: r, action: "REJECT" });
                                  setNote("");
                                },
                              },
                            ],
                          },
                        ]}
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
      )}

      <Dialog
        open={Boolean(target)}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {target?.action === "APPROVE"
                ? "Duyệt yêu cầu trả hàng / hoàn tiền"
                : "Từ chối yêu cầu trả hàng"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleConfirm} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Sản phẩm:{" "}
              <strong className="text-foreground">
                {target?.item.productName}
              </strong>{" "}
              (SL: {target?.item.quantity}) — Khách hàng:{" "}
              <strong className="text-foreground">
                {target?.item.buyerName}
              </strong>
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="return-resolution-note">Ghi chú xử lý</Label>
              <Input
                id="return-resolution-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  target?.action === "REJECT"
                    ? "Nhập lý do từ chối..."
                    : "Ghi chú xác nhận (tùy chọn)..."
                }
                required={target?.action === "REJECT"}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTarget(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant={
                  target?.action === "REJECT" ? "destructive" : "default"
                }
                disabled={Boolean(busyId)}
              >
                {busyId ? "Đang xử lý..." : "Xác nhận"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open) setRefundTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận đã hoàn tiền thủ công</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleManualRefundConfirm} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Chỉ Chủ sở hữu tổ chức mới được xác nhận hoàn tiền cho đơn{" "}
              <strong className="text-foreground">
                #{formatShortId(refundTarget?.orderId ?? "")}
              </strong>
              .
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="manual-refund-method">Phương thức hoàn tiền</Label>
              <NativeSelect
                id="manual-refund-method"
                value={refundMethod}
                onChange={(e) =>
                  setRefundMethod(e.target.value as "BANK_TRANSFER" | "CASH")
                }
              >
                <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                <option value="CASH">Tiền mặt (Biên nhận)</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-refund-ref">Mã giao dịch chuyển khoản</Label>
              <Input
                id="manual-refund-ref"
                value={refundRef}
                onChange={(e) => setRefundRef(e.target.value)}
                placeholder="VD: VNP-REF-20261117..."
                required={refundMethod === "BANK_TRANSFER"}
              />
            </div>
            {refundTarget?.refundStatus === "PROCESSING_MANUAL" ? (
              <div className="space-y-1.5">
                <Label htmlFor="manual-refund-proof">
                  Chứng từ hoàn tiền (PRIVATE_EVIDENCE)
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="manual-refund-proof"
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={uploadingProof}
                    onChange={handleProofUpload}
                  />
                  {uploadingProof ? (
                    <Upload className="h-4 w-4 animate-pulse text-muted-foreground" />
                  ) : null}
                </div>
                {proofFileName ? (
                  <p className="text-xs text-primary">
                    Đã đính kèm: {proofFileName}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="manual-refund-note">Ghi chú</Label>
              <Input
                id="manual-refund-note"
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Ghi chú chuyển khoản..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefundTarget(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={Boolean(busyId) || uploadingProof}
              >
                {busyId ? "Đang xử lý..." : "Xác nhận"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(receiveTarget)}
        onOpenChange={(open) => {
          if (!open) setReceiveTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận nhận hàng hoàn & kiểm tra</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReceiveReturn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="return-receive-condition">Tình trạng hàng nhận lại</Label>
              <NativeSelect
                id="return-receive-condition"
                value={receiveCondition}
                onChange={(e) =>
                  setReceiveCondition(
                    e.target.value as "RESELLABLE" | "DAMAGED"
                  )
                }
              >
                <option value="RESELLABLE">
                  RESELLABLE — Còn bán lại được (cộng tồn kho)
                </option>
                <option value="DAMAGED">
                  DAMAGED — Hư hỏng (không cộng tồn kho)
                </option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="return-inspection-note">Ghi chú kiểm tra</Label>
              <Input
                id="return-inspection-note"
                value={inspectionNote}
                onChange={(e) => setInspectionNote(e.target.value)}
                placeholder="Mô tả tình trạng hàng khi nhận..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReceiveTarget(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={Boolean(busyId)}>
                {busyId ? "Đang xử lý..." : "Xác nhận nhận hàng"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(takeoverTarget)}
        onOpenChange={(open) => {
          if (!open) setTakeoverTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tiếp quản xử lý hoàn tiền</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTakeoverManualRefund} className="space-y-4">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={statementChecked}
                onChange={(e) => setStatementChecked(e.target.checked)}
                className="mt-1"
              />
              <span>
                Tôi xác nhận đã kiểm tra sao kê ngân hàng / sổ quỹ và chắc chắn
                giao dịch hoàn tiền này chưa được thực hiện trước đó.
              </span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="takeover-refund-note">Lý do tiếp quản</Label>
              <Input
                id="takeover-refund-note"
                value={takeoverNote}
                onChange={(e) => setTakeoverNote(e.target.value)}
                placeholder="VD: Đã kiểm tra sao kê, nhân viên trước bận..."
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTakeoverTarget(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={Boolean(busyId) || !statementChecked}
              >
                {busyId ? "Đang xử lý..." : "Xác nhận tiếp quản"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
