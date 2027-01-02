"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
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
import { formatDateTime, formatShortId, formatVnd } from "@/shared/lib/utils";
import { useIsMobile } from "@/shared/hooks/use-mobile";

interface ReturnActionState {
  isPending: boolean;
  canReceive: boolean;
  isAwaitingManualRefund: boolean;
  isClaimed: boolean;
  isClaimedByMe: boolean;
  isClaimedByOther: boolean;
  isOverdue: boolean;
  mustUseClaimProtocol: boolean;
  canClaim: boolean;
  canConfirm: boolean;
  canTakeover: boolean;
  canRetry: boolean;
}

function resolveReturnActions(
  r: OrgReturnItem,
  opts: {
    isOwner: boolean;
    currentUserId?: string;
    manualRefundClaimEnabled: boolean;
    nowMs: number;
  }
): ReturnActionState {
  const isPending = r.status === "REQUESTED";
  const canReceive = r.status === "APPROVED" && r.returnType === "REFUND";
  const isAwaitingManualRefund =
    r.status === "APPROVED_PENDING_MANUAL_REFUND" ||
    r.status === "REFUND_FAILED";
  const isClaimed = r.refundStatus === "PROCESSING_MANUAL";
  const isClaimedByMe =
    isClaimed &&
    Boolean(opts.currentUserId) &&
    r.claimedByProfileId === opts.currentUserId;
  const isClaimedByOther =
    isClaimed &&
    Boolean(opts.currentUserId) &&
    r.claimedByProfileId !== opts.currentUserId;
  const isOverdue =
    isClaimed &&
    Boolean(r.claimExpiresAt) &&
    Date.parse(r.claimExpiresAt as string) < opts.nowMs;
  const mustUseClaimProtocol = opts.manualRefundClaimEnabled || isClaimed;

  return {
    isPending,
    canReceive,
    isAwaitingManualRefund,
    isClaimed,
    isClaimedByMe,
    isClaimedByOther,
    isOverdue,
    mustUseClaimProtocol,
    canClaim:
      opts.isOwner &&
      isAwaitingManualRefund &&
      !isClaimed &&
      opts.manualRefundClaimEnabled,
    canConfirm:
      opts.isOwner &&
      isAwaitingManualRefund &&
      (!mustUseClaimProtocol || isClaimedByMe),
    canTakeover: opts.isOwner && isAwaitingManualRefund && isClaimedByOther,
    canRetry: r.status === "REFUND_FAILED",
  };
}

export function OrgReturnsTable({
  organizationId,
  currentUserRole,
  currentUserId,
  manualRefundClaimEnabled = false,
  initialReturns,
}: {
  organizationId: string;
  currentUserRole?: OrganizationMemberRole;
  currentUserId?: string;
  manualRefundClaimEnabled?: boolean;
  initialReturns: OrgReturnItem[];
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const isOwner =
    currentUserRole === "ORG_OWNER" || currentUserRole === "OWNER";
  const [rows, setRows] = React.useState<OrgReturnItem[]>(initialReturns);
  const [prevInitialReturns, setPrevInitialReturns] = React.useState(initialReturns);
  if (prevInitialReturns !== initialReturns) {
    setPrevInitialReturns(initialReturns);
    setRows(initialReturns);
  }
  const [nowMs] = React.useState(() => Date.now());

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
  const activeRefundDialogIdRef = React.useRef<string | null>(null);
  const uploadSeqRef = React.useRef(0);

  const [receiveTarget, setReceiveTarget] =
    React.useState<OrgReturnItem | null>(null);
  const [receiveCondition, setReceiveCondition] = React.useState<
    "" | "RESELLABLE" | "DAMAGED"
  >("");
  const [inspectionNote, setInspectionNote] = React.useState("");

  const [takeoverTarget, setTakeoverTarget] =
    React.useState<OrgReturnItem | null>(null);
  const [statementChecked, setStatementChecked] = React.useState(false);
  const [takeoverNote, setTakeoverNote] = React.useState("");

  const [busyId, setBusyId] = React.useState<string | null>(null);

  function openRefundDialog(r: OrgReturnItem) {
    activeRefundDialogIdRef.current = r.id;
    uploadSeqRef.current += 1;
    setRefundTarget(r);
    setRefundRef("");
    setRefundNote("");
    setRefundMethod("BANK_TRANSFER");
    setProofMediaId(null);
    setProofFileName(null);
    setUploadingProof(false);
  }

  function closeRefundDialog() {
    activeRefundDialogIdRef.current = null;
    uploadSeqRef.current += 1;
    setRefundTarget(null);
    setProofMediaId(null);
    setProofFileName(null);
    setUploadingProof(false);
  }

  function openReceiveDialog(r: OrgReturnItem) {
    setReceiveTarget(r);
    setReceiveCondition("");
    setInspectionNote("");
  }

  function openTakeoverDialog(r: OrgReturnItem) {
    setTakeoverTarget(r);
    setStatementChecked(false);
    setTakeoverNote("");
  }

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusyId(target.item.id);
    try {
      const updated = await orgOpsHttpApi.resolveOrderReturn(
        organizationId,
        target.item.orderId,
        target.item.id,
        { action: target.action, resolutionNote: note },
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
    if (!receiveTarget || !receiveCondition) return;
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
      setReceiveCondition("");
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
      toast.success("Đã nhận trách nhiệm xử lý hoàn tiền");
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
        {
          statementChecked,
          note: takeoverNote,
          expectedClaimVersion: takeoverTarget.claimVersion ?? 0,
        },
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
    if (!file || !refundTarget) return;
    const targetReturnId = refundTarget.id;
    const seq = ++uploadSeqRef.current;
    setUploadingProof(true);
    try {
      const uploaded = await uploadMediaFile({
        purpose: "PRIVATE_EVIDENCE",
        file,
        organizationId,
        scope: "org",
        documentType: "REFUND_PROOF",
      });
      if (
        activeRefundDialogIdRef.current !== targetReturnId ||
        uploadSeqRef.current !== seq
      ) {
        return;
      }
      if (!uploaded.mediaId) {
        throw new Error("Không nhận được mediaId chứng từ");
      }
      setProofMediaId(uploaded.mediaId);
      setProofFileName(uploaded.fileName || file.name);
      toast.success("Đã tải lên chứng từ hoàn tiền (PRIVATE_EVIDENCE)");
    } catch (err) {
      if (
        activeRefundDialogIdRef.current === targetReturnId &&
        uploadSeqRef.current === seq
      ) {
        toast.error(
          err instanceof Error ? err.message : "Không thể tải lên chứng từ"
        );
      }
    } finally {
      if (
        activeRefundDialogIdRef.current === targetReturnId &&
        uploadSeqRef.current === seq
      ) {
        setUploadingProof(false);
      }
    }
  }

  async function handleManualRefundConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    const isClaimed = refundTarget.refundStatus === "PROCESSING_MANUAL";
    const mustUseClaimProtocol = manualRefundClaimEnabled || isClaimed;
    if (mustUseClaimProtocol && !proofMediaId) {
      toast.error("Vui lòng tải lên chứng từ hoàn tiền trước khi xác nhận.");
      return;
    }
    setBusyId(refundTarget.id);
    try {
      const input =
        mustUseClaimProtocol || proofMediaId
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
      closeRefundDialog();
      setRefundRef("");
      setRefundNote("");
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

  const refundTargetRequiresProof =
    Boolean(refundTarget) &&
    (manualRefundClaimEnabled ||
      refundTarget?.refundStatus === "PROCESSING_MANUAL");

  return (
    <>
      {isMobile ? (
        <div className="space-y-3" data-testid="returns-mobile-cards">
          {rows.map((r) => {
            const act = resolveReturnActions(r, {
              isOwner,
              currentUserId,
              manualRefundClaimEnabled,
              nowMs,
            });
            return (
              <Card key={r.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      #{formatShortId(r.id)} · Đơn #{formatShortId(r.orderId)}
                    </p>
                    <p className="font-semibold text-foreground">
                      {r.buyerName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {r.productName} · SL{" "}
                      <span className="tabular-nums">{r.quantity}</span>
                      {r.refundAmount != null
                        ? ` · ${formatVnd(r.refundAmount)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={r.status} domain="return" />
                    {act.isOverdue ? (
                      <Badge variant="destructive" className="text-[10px]">
                        OVERDUE
                      </Badge>
                    ) : null}
                  </div>
                </div>
                {r.refundReference || act.isClaimed ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {r.refundReference ? (
                      <span className="font-mono">{r.refundReference}</span>
                    ) : null}
                    {act.isClaimed ? (
                      <Badge variant="outline" className="text-[10px]">
                        {act.isClaimedByMe
                          ? `Bạn đang xử lý (v${r.claimVersion ?? 1})`
                          : `Người khác giữ claim (v${r.claimVersion ?? 1})`}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {r.reason}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(r.createdAt)}
                  </span>
                  {act.canReceive ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => openReceiveDialog(r)}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Nhận hàng hoàn
                    </Button>
                  ) : act.canClaim ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => handleClaimManualRefund(r)}
                    >
                      <Hand className="h-3.5 w-3.5" />
                      Nhận trách nhiệm
                    </Button>
                  ) : act.canConfirm ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => openRefundDialog(r)}
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      Xác nhận hoàn tiền
                    </Button>
                  ) : act.canTakeover ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => openTakeoverDialog(r)}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Kiểm tra & Tiếp quản
                    </Button>
                  ) : act.isPending ? (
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
                  ) : act.canRetry ? (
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
                const act = resolveReturnActions(r, {
                  isOwner,
                  currentUserId,
                  manualRefundClaimEnabled,
                  nowMs,
                });
                const hasAnyAction =
                  act.isPending ||
                  act.canReceive ||
                  act.canClaim ||
                  act.canConfirm ||
                  act.canTakeover ||
                  act.canRetry;
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs" title={r.id}>
                      #{formatShortId(r.id)}
                    </TableCell>
                    <TableCell className="font-mono text-xs" title={r.orderId}>
                      #{formatShortId(r.orderId)}
                    </TableCell>
                    <TableCell className="font-medium">{r.buyerName}</TableCell>
                    <TableCell>
                      <div>{r.productName}</div>
                      {r.refundAmount != null ? (
                        <div className="text-xs font-medium text-muted-foreground tabular-nums">
                          Hoàn: {formatVnd(r.refundAmount)}
                        </div>
                      ) : null}
                    </TableCell>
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
                        {act.isClaimed ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge variant="outline" className="w-fit text-[10px]">
                              {act.isClaimedByMe
                                ? `Bạn giữ claim (v${r.claimVersion ?? 1})`
                                : `Claim: ${r.claimedByProfileId} (v${r.claimVersion ?? 1})`}
                            </Badge>
                            {act.isOverdue ? (
                              <Badge
                                variant="destructive"
                                className="w-fit text-[10px]"
                              >
                                <AlertTriangle className="mr-0.5 h-2.5 w-2.5" />
                                OVERDUE
                              </Badge>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="w-[1%] whitespace-nowrap text-right">
                      {!hasAnyAction ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <RowActionsMenu
                          ariaLabel={`Thao tác cho yêu cầu trả hàng #${formatShortId(r.id)}`}
                          disabled={busyId === r.id}
                          primaryAction={
                            act.canReceive
                              ? {
                                  label: "Nhận hàng hoàn",
                                  icon: PackageCheck,
                                  onClick: () => openReceiveDialog(r),
                                }
                              : act.canClaim
                                ? {
                                    label: "Nhận trách nhiệm",
                                    icon: Hand,
                                    onClick: () => handleClaimManualRefund(r),
                                  }
                                : act.canConfirm
                                  ? {
                                      label: "Xác nhận hoàn tiền",
                                      icon: Banknote,
                                      onClick: () => openRefundDialog(r),
                                    }
                                  : act.canTakeover
                                    ? {
                                        label: "Kiểm tra & Tiếp quản",
                                        icon: ShieldAlert,
                                        onClick: () => openTakeoverDialog(r),
                                      }
                                    : act.isPending
                                      ? {
                                          label: "Duyệt",
                                          icon: CheckCircle2,
                                          onClick: () => {
                                            setTarget({
                                              item: r,
                                              action: "APPROVE",
                                            });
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
                                  id: "retry",
                                  label: "Thử lại hoàn tiền",
                                  icon: RefreshCw,
                                  hidden: !act.canRetry,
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
                                  hidden: !act.isPending,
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
          if (!open) closeRefundDialog();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận đã hoàn tiền thủ công</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleManualRefundConfirm} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Đơn hàng</span>
                <span className="font-mono font-medium">
                  #{formatShortId(refundTarget?.orderId ?? "")}
                </span>
              </div>
              {refundTarget?.refundAmount != null ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Số tiền cần hoàn</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatVnd(refundTarget.refundAmount)}
                  </span>
                </div>
              ) : null}
              {refundTarget?.refundReference ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mã tham chiếu</span>
                  <span className="font-mono font-medium">
                    {refundTarget.refundReference}
                  </span>
                </div>
              ) : null}
              {refundTarget?.claimedByProfileId ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Người giữ claim</span>
                  <span className="font-medium">
                    {refundTarget.claimedByProfileId} (v
                    {refundTarget.claimVersion ?? 1})
                  </span>
                </div>
              ) : null}
            </div>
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
            {refundTargetRequiresProof ? (
              <div className="space-y-1.5">
                <Label htmlFor="manual-refund-proof">
                  Chứng từ hoàn tiền (PRIVATE_EVIDENCE — bắt buộc)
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
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Tải lên ảnh chuyển khoản hoặc biên nhận tiền mặt trước khi xác nhận.
                  </p>
                )}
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
                onClick={closeRefundDialog}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={
                  Boolean(busyId) ||
                  uploadingProof ||
                  (refundTargetRequiresProof && !proofMediaId)
                }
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
              <Label htmlFor="return-receive-condition">
                Tình trạng hàng nhận lại (bắt buộc kiểm tra thực tế)
              </Label>
              <NativeSelect
                id="return-receive-condition"
                value={receiveCondition}
                onChange={(e) =>
                  setReceiveCondition(
                    e.target.value as "" | "RESELLABLE" | "DAMAGED"
                  )
                }
                required
              >
                <option value="">-- Chọn tình trạng thực tế --</option>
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
              <Button
                type="submit"
                disabled={Boolean(busyId) || !receiveCondition}
              >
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
            <DialogTitle>Kiểm tra & Tiếp quản xử lý hoàn tiền</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTakeoverManualRefund} className="space-y-4">
            <div className="rounded-lg border border-warning/40 bg-warning-bg/40 p-3 text-xs space-y-1">
              <p className="font-medium text-foreground">
                Đã có người nhận xử lý hoàn tiền ({takeoverTarget?.claimedByProfileId} · v{takeoverTarget?.claimVersion ?? 1}).
              </p>
              {takeoverTarget?.refundAmount != null ? (
                <p>Số tiền hoàn: {formatVnd(takeoverTarget.refundAmount)}</p>
              ) : null}
              {takeoverTarget?.refundReference ? (
                <p className="font-mono">
                  Mã tham chiếu: {takeoverTarget.refundReference}
                </p>
              ) : null}
              <p className="text-muted-foreground">
                Kiểm tra sao kê trước khi tiếp quản để tránh chuyển tiền hai lần.
              </p>
            </div>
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
