"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminHttpApi } from "@/features/admin/api/admin.http";
import { useAdminCategoryLookup } from "@/features/admin/components/admin-category-lookup";
import { formatServiceCategory } from "@/features/admin/lib/admin-labels";
import {
  CREDENTIAL_STATUS_META,
  formatCredentialDate,
  getCredentialExpiryNotice,
  serializeCredentialDocuments,
  type AdminTechnicianCredentialsGroup,
  type CredentialItem,
  type CredentialStatus,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { CredentialHistoryList } from "@/shared/ui/credential-history-list";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

export function AdminQualificationsPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const queryClient = useQueryClient();
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const categoryLookup = useAdminCategoryLookup();

  const credQueryKey = ["admin", "provider-credentials", organizationId] as const;
  const techCredQueryKey = ["admin", "provider-technician-credentials", organizationId] as const;
  const eligQueryKey = ["admin", "provider-eligibility", organizationId] as const;

  const credentialsQuery = useQuery({
    queryKey: credQueryKey,
    queryFn: () => adminHttpApi.adminListProviderCredentials(organizationId),
  });

  const techCredentialsQuery = useQuery({
    queryKey: techCredQueryKey,
    queryFn: () => adminHttpApi.adminListProviderTechnicianCredentials(organizationId),
  });

  const eligibilityQuery = useQuery({
    queryKey: eligQueryKey,
    queryFn: () => adminHttpApi.adminListProviderEligibility(organizationId),
  });

  const verifyMutation = useMutation({
    mutationFn: (vars: {
      credentialId: string;
      decision: Exclude<CredentialStatus, "PENDING">;
      reason?: string;
    }) =>
      adminHttpApi.adminVerifyCredential(vars.credentialId, {
        decision: vars.decision,
        reason: vars.reason,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<CredentialItem[]>(credQueryKey, (prev = []) =>
        prev.map((it) => (it.id === updated.id ? updated : it))
      );
      queryClient.setQueryData<AdminTechnicianCredentialsGroup[]>(techCredQueryKey, (prev = []) =>
        prev.map((group) => ({
          ...group,
          credentials: group.credentials.map((it) => (it.id === updated.id ? updated : it)),
        }))
      );
      void queryClient.invalidateQueries({ queryKey: eligQueryKey });
      toast.success(`Đã cập nhật hồ sơ ${updated.credentialTypeName}.`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái hồ sơ."
      );
    },
  });

  function handleVerify(
    credentialId: string,
    decision: Exclude<CredentialStatus, "PENDING">
  ) {
    const reason = (reasons[credentialId] ?? "").trim();
    if (decision !== "VERIFIED" && !reason) {
      toast.error("Vui lòng nhập lý do từ chối hoặc thu hồi.");
      return;
    }
    verifyMutation.mutate({
      credentialId,
      decision,
      reason: reason || undefined,
    });
  }

  const items = credentialsQuery.data ?? [];
  const techGroups = techCredentialsQuery.data ?? [];
  const eligibilityItems = eligibilityQuery.data ?? [];
  const busyId = verifyMutation.isPending
    ? verifyMutation.variables?.credentialId ?? null
    : null;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">
            Hồ sơ năng lực &amp; Chứng chỉ doanh nghiệp
          </h2>
        </div>
        <div className="space-y-4 p-5">
          {eligibilityItems.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {eligibilityItems.map((el) => (
                <Badge
                  key={el.categoryCode}
                  variant={el.eligible ? "success" : "secondary"}
                  className="gap-1.5 text-xs"
                >
                  <span>{el.categoryName}:</span>
                  <span className="font-semibold">
                    {el.eligible ? "Đủ điều kiện" : "Chưa đạt"}
                  </span>
                </Badge>
              ))}
            </div>
          ) : null}

          {credentialsQuery.isPending ? (
            <div
              className="flex flex-col gap-3"
              role="status"
              aria-busy="true"
              aria-label="Đang tải hồ sơ chứng chỉ"
            >
              {[0, 1].map((row) => (
                <div
                  key={row}
                  className="flex flex-col gap-3 rounded-lg border border-border p-4"
                >
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Tổ chức chưa nộp hồ sơ chứng chỉ doanh nghiệp nào.
            </p>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <AdminCredentialReviewCard
                  key={item.id}
                  item={item}
                  organizationId={organizationId}
                  categoryLookup={categoryLookup}
                  reasonValue={reasons[item.id] ?? item.rejectionReason ?? ""}
                  isBusy={busyId === item.id}
                  onReasonChange={(val) =>
                    setReasons((prev) => ({ ...prev, [item.id]: val }))
                  }
                  onVerify={(decision) => handleVerify(item.id, decision)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">
            Hồ sơ chứng chỉ Kỹ thuật viên
          </h2>
        </div>
        <div className="space-y-4 p-5">
          {techCredentialsQuery.isPending ? (
            <div className="space-y-3" role="status" aria-busy="true">
              <Skeleton className="h-20 w-full rounded-lg" />
            </div>
          ) : techCredentialsQuery.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {techCredentialsQuery.error instanceof Error
                    ? techCredentialsQuery.error.message
                    : "Không thể tải danh sách chứng chỉ kỹ thuật viên."}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void techCredentialsQuery.refetch()}
                >
                  Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          ) : techGroups.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Tổ chức chưa có kỹ thuật viên nào được đăng ký.
            </p>
          ) : (
            <div className="space-y-5">
              {techGroups.map((group) => (
                <div
                  key={group.technicianId}
                  className="space-y-3 rounded-lg border border-border/80 bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        {group.fullName}
                      </h3>
                      <Badge
                        variant={group.status === "ACTIVE" ? "success" : "secondary"}
                      >
                        {group.status === "ACTIVE" ? "Đang hoạt động" : "Tạm ngưng"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.specialties.map((code) => (
                        <Badge key={code} variant="outline" className="text-xs font-normal">
                          {formatServiceCategory(code, categoryLookup)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  {group.credentials.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Kỹ thuật viên chưa nộp chứng chỉ chuyên môn nào.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {group.credentials.map((item) => (
                        <AdminCredentialReviewCard
                          key={item.id}
                          item={item}
                          organizationId={organizationId}
                          categoryLookup={categoryLookup}
                          reasonValue={reasons[item.id] ?? item.rejectionReason ?? ""}
                          isBusy={busyId === item.id}
                          onReasonChange={(val) =>
                            setReasons((prev) => ({ ...prev, [item.id]: val }))
                          }
                          onVerify={(decision) => handleVerify(item.id, decision)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function AdminCredentialReviewCard({
  item,
  organizationId,
  categoryLookup,
  reasonValue,
  isBusy,
  onReasonChange,
  onVerify,
}: {
  item: CredentialItem;
  organizationId: string;
  categoryLookup: ReturnType<typeof useAdminCategoryLookup>;
  reasonValue: string;
  isBusy: boolean;
  onReasonChange: (value: string) => void;
  onVerify: (decision: Exclude<CredentialStatus, "PENDING">) => void;
}) {
  const expiryText = formatCredentialDate(item.expiresAt);
  const expiryNotice = getCredentialExpiryNotice(item.expiresAt, item.effectiveStatus);
  const isExpired = item.effectiveStatus === "EXPIRED";
  const statusMeta = CREDENTIAL_STATUS_META[item.effectiveStatus];
  const canApprove =
    item.effectiveStatus !== "VERIFIED" && !isExpired && item.documents.length > 0;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-secondary/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">
            {item.credentialTypeName}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {item.credentialTypeCode}
            </code>
            {item.requiredByCategoryCodes.length > 0 ? (
              <span>
                Áp dụng:{" "}
                {item.requiredByCategoryCodes
                  .map((c) => formatServiceCategory(c, categoryLookup))
                  .join(", ")}
              </span>
            ) : null}
            {expiryText ? (
              <span
                className={
                  isExpired || expiryNotice?.severity === "destructive"
                    ? "font-medium text-destructive"
                    : expiryNotice?.severity === "warning"
                      ? "font-medium text-amber-700 dark:text-amber-400"
                      : ""
                }
              >
                Hết hạn: {expiryText}
                {expiryNotice && !isExpired ? ` (${expiryNotice.label})` : ""}
              </span>
            ) : null}
          </div>
        </div>
        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
      </div>

      <EvidenceDocumentsList
        value={serializeCredentialDocuments(
          item.documents,
          item.credentialTypeCode,
          item.credentialTypeName
        )}
        organizationId={organizationId}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          placeholder="Lý do (bắt buộc khi từ chối / thu hồi)"
          value={reasonValue}
          disabled={isBusy}
          onChange={(e) => onReasonChange(e.target.value)}
          className="h-8 text-xs"
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={isBusy || !canApprove}
            onClick={() => onVerify("VERIFIED")}
          >
            Duyệt
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => onVerify("REJECTED")}
          >
            Từ chối
          </Button>
          {item.status === "VERIFIED" ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isBusy}
              onClick={() => onVerify("REVOKED")}
            >
              Thu hồi
            </Button>
          ) : null}
        </div>
      </div>

      <CredentialHistoryList
        queryKey={["admin", "credential-history", item.id]}
        fetchHistory={() => adminHttpApi.adminListCredentialHistory(item.id)}
      />
    </div>
  );
}
