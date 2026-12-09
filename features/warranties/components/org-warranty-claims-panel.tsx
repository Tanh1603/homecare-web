"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { warrantiesHttpApi, type WarrantyClaimItem } from "../api/warranties.http";
import { Button } from "@/shared/ui/button";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { FormDrawer, FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { formatDate, formatShortId } from "@/shared/lib/utils";

/**
 * Org Partner incoming WarrantyClaims panel.
 * Providers may submit authorization evidence and respond to WORKMANSHIP claims
 * (accept -> spawns a free warranty rework booking), but NEVER self-verify manufacturer status.
 */
export function OrgWarrantyClaimsPanel({
  organizationId,
}: {
  organizationId?: string;
} = {}) {
  const queryClient = useQueryClient();
  const queryKey = React.useMemo(
    () => ["org", organizationId ?? "current", "warranty-claims"] as const,
    [organizationId]
  );
  const [rejectTarget, setRejectTarget] = React.useState<WarrantyClaimItem | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [evidenceTarget, setEvidenceTarget] = React.useState<WarrantyClaimItem | null>(null);
  const [evidenceRef, setEvidenceRef] = React.useState("");

  const claimsQuery = useQuery({
    queryKey,
    queryFn: () => warrantiesHttpApi.orgListClaims(),
    retry: false,
  });

  const respondMutation = useMutation({
    mutationFn: (vars: {
      claimId: string;
      accepted: boolean;
      rejectionReason?: string;
      version?: number;
    }) =>
      warrantiesHttpApi.orgRespondClaim(
        vars.claimId,
        { accepted: vars.accepted, rejectionReason: vars.rejectionReason },
        vars.version
      ),
    onSuccess: (updated, vars) => {
      queryClient.setQueryData<WarrantyClaimItem[]>(queryKey, (prev = []) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (vars.accepted) {
        toast.success(
          updated.reworkBookingId
            ? `Đã tiếp nhận yêu cầu bảo hành và tạo lịch sửa chữa lại miễn phí (#${formatShortId(updated.reworkBookingId)})`
            : "Đã tiếp nhận yêu cầu bảo hành"
        );
      } else {
        toast.success("Đã từ chối yêu cầu bảo hành. Hệ thống không tự tạo đơn trả phí.");
        setRejectTarget(null);
        setRejectReason("");
      }
    },
    onError: (err, vars) => {
      toast.error(
        err instanceof Error
          ? err.message
          : vars.accepted
            ? "Không thể tiếp nhận yêu cầu"
            : "Từ chối yêu cầu thất bại"
      );
    },
  });

  const evidenceMutation = useMutation({
    mutationFn: (vars: { claimId: string; evidenceRef: string }) =>
      warrantiesHttpApi.orgAppendClaimEvidence(vars.claimId, {
        evidenceKind: "AUTHORIZATION",
        evidenceRef: vars.evidenceRef,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<WarrantyClaimItem[]>(queryKey, (prev = []) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      toast.success("Đã nộp bằng chứng ủy quyền để quản trị viên xem xét");
      setEvidenceTarget(null);
      setEvidenceRef("");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể nộp bằng chứng");
    },
  });

  const claims = React.useMemo(() => claimsQuery.data ?? [], [claimsQuery.data]);
  const saving = respondMutation.isPending || evidenceMutation.isPending;

  const columns = React.useMemo<DataTableColumn<WarrantyClaimItem>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Mã Claim",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{formatShortId(row.original.id)}</span>
        ),
      },
      {
        accessorKey: "warrantyCategory",
        header: "Loại BH",
        cell: ({ row }) => (
          <span className="text-xs">{row.original.warrantyCategory}</span>
        ),
      },
      {
        accessorKey: "issueDescription",
        header: "Mô tả sự cố",
        cell: ({ row }) => (
          <span className="block max-w-xs truncate text-xs">
            {row.original.issueDescription}
          </span>
        ),
      },
      {
        accessorKey: "claimStatus",
        header: "Trạng thái",
        cell: ({ row }) => <StatusBadge status={row.original.claimStatus} />,
      },
      {
        accessorKey: "reportedAt",
        header: "Ngày báo",
        cell: ({ row }) => (
          <span className="text-xs">{formatDate(row.original.reportedAt)}</span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => {
          const c = row.original;
          const canRespond =
            c.claimStatus === "SUBMITTED" || c.claimStatus === "PENDING_VERIFICATION";
          return (
            <div className="space-x-1.5 text-right">
              {canRespond && (
                <>
                  <Button
                    size="sm"
                    variant="default"
                    disabled={saving}
                    onClick={() =>
                      respondMutation.mutate({
                        claimId: c.id,
                        accepted: true,
                        version: c.version,
                      })
                    }
                  >
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                    Chấp nhận
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => {
                      setRejectTarget(c);
                      setRejectReason("");
                    }}
                  >
                    <XCircle className="mr-1 h-3.5 w-3.5" />
                    Từ chối
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEvidenceTarget(c);
                  setEvidenceRef("");
                }}
              >
                <FileUp className="mr-1 h-3.5 w-3.5" />
                Nộp bằng chứng
              </Button>
            </div>
          );
        },
      },
    ],
    [respondMutation, saving]
  );

  if (claimsQuery.isPending) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Đang tải yêu cầu bảo hành">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="space-y-2 rounded-xl border border-border bg-card p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  function handleRejectSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.error("Vui lòng nhập lý do từ chối.");
      return;
    }
    respondMutation.mutate({
      claimId: rejectTarget.id,
      accepted: false,
      rejectionReason: rejectReason.trim(),
      version: rejectTarget.version,
    });
  }

  function handleEvidenceSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!evidenceTarget || !evidenceRef.trim()) return;
    evidenceMutation.mutate({
      claimId: evidenceTarget.id,
      evidenceRef: evidenceRef.trim(),
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Yêu cầu bảo hành gửi tới tổ chức</h2>
          <p className="text-xs text-muted-foreground">
            Chấp nhận yêu cầu bảo hành tay nghề sẽ tự động tạo lịch sửa chữa lại miễn phí theo chính sách áp dụng. Bảo hành chính hãng do Quản trị viên HomeCare xác minh.
          </p>
        </div>
        {claimsQuery.isFetching && !claimsQuery.isPending ? (
          <span role="status" className="text-xs text-muted-foreground">
            Đang cập nhật dữ liệu…
          </span>
        ) : null}
      </div>

      {claimsQuery.isError ? (
        <ErrorState
          title="Không thể tải danh sách yêu cầu bảo hành"
          message={
            claimsQuery.error instanceof Error
              ? claimsQuery.error.message
              : "Vui lòng kiểm tra kết nối và thử lại."
          }
          onRetry={() => void claimsQuery.refetch()}
        />
      ) : claims.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="Chưa có yêu cầu bảo hành nào"
          description="Khi khách hàng gửi yêu cầu bảo hành tay nghề hoặc linh kiện, yêu cầu sẽ xuất hiện tại đây."
        />
      ) : (
        <DataTable
          hideSearch
          serverSide
          data={claims}
          columns={columns}
          renderMobileCard={(c) => {
            const isPending = c.claimStatus === "SUBMITTED";
            return (
              <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      #{formatShortId(c.id)} ·{" "}
                      {c.warrantyCategory === "SERVICE_WORKMANSHIP"
                        ? "Bảo hành tay nghề"
                        : "Bảo hành linh kiện"}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-foreground">
                      {c.issueDescription}
                    </p>
                  </div>
                  <StatusBadge status={c.claimStatus} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {c.reportedAt ? formatDate(c.reportedAt) : "—"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isPending ? (
                      <>
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() =>
                            respondMutation.mutate({
                              claimId: c.id,
                              accepted: true,
                              version: c.version,
                            })
                          }
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          Chấp nhận
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => {
                            setRejectTarget(c);
                            setRejectReason("");
                          }}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          Từ chối
                        </Button>
                      </>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEvidenceTarget(c);
                        setEvidenceRef("");
                      }}
                    >
                      <FileUp className="mr-1 h-3.5 w-3.5" />
                      Nộp bằng chứng
                    </Button>
                  </div>
                </div>
              </div>
            );
          }}
        />
      )}

      <FormDrawer
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Từ chối yêu cầu bảo hành"
        description="Ghi rõ lý do từ chối. Hệ thống không tự chuyển sang sửa chữa trả phí."
        onSubmit={handleRejectSubmit}
        saving={saving}
        submitLabel="Xác nhận từ chối"
      >
        <FormSection title="Lý do từ chối">
          <FormField label="Lý do" htmlFor="warranty-reject-reason" required>
            <Input
              id="warranty-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Lỗi ngoài hạng mục công việc đã thực hiện"
            />
          </FormField>
        </FormSection>
      </FormDrawer>

      <FormDrawer
        open={Boolean(evidenceTarget)}
        onClose={() => setEvidenceTarget(null)}
        title="Nộp bằng chứng ủy quyền hãng"
        description="Bằng chứng sẽ được gửi tới Quản trị viên HomeCare xem xét và xác minh."
        onSubmit={handleEvidenceSubmit}
        saving={saving}
        submitLabel="Gửi bằng chứng"
      >
        <FormSection title="Tài liệu ủy quyền">
          <FormField label="Đường dẫn hoặc mã tài liệu" htmlFor="warranty-evidence-ref" required>
            <Input
              id="warranty-evidence-ref"
              value={evidenceRef}
              onChange={(e) => setEvidenceRef(e.target.value)}
              placeholder="https://..."
            />
          </FormField>
        </FormSection>
      </FormDrawer>
    </div>
  );
}
