"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminHttpApi } from "@/features/admin/api/admin.http";
import { useAdminCategoryLookup } from "@/features/admin/components/admin-category-lookup";
import { formatServiceCategory } from "@/features/admin/lib/admin-labels";
import { serializeUploadedMediaRefs } from "@/shared/api/media-upload";
import type {
  CredentialItem,
  CredentialStatus,
  EffectiveRequirementStatus,
} from "@/shared/api/service-categories";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

const STATUS_LABELS: Record<EffectiveRequirementStatus, string> = {
  PENDING: "Chờ duyệt",
  VERIFIED: "Đã xác minh",
  REJECTED: "Từ chối",
  REVOKED: "Đã thu hồi",
  EXPIRED: "Hết hạn",
  MISSING: "Thiếu hồ sơ",
  BLOCKED: "Chưa hỗ trợ",
};

function toSerializedDocs(item: CredentialItem): string {
  if (!item.documents?.length) return "[]";
  return serializeUploadedMediaRefs(
    item.documents.map((doc) => ({
      mediaId: doc.mediaId ?? undefined,
      documentType: item.credentialTypeCode,
      fileName: doc.fileName ?? item.credentialTypeName,
      objectKey: doc.objectKey ?? doc.mediaId ?? doc.id,
      bucket: doc.bucket ?? "private-docs",
      contentType: doc.contentType ?? undefined,
    }))
  );
}

function formatExpiryDate(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("vi-VN");
}

export function AdminQualificationsPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const queryClient = useQueryClient();
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const categoryLookup = useAdminCategoryLookup();

  const credQueryKey = ["admin", "provider-credentials", organizationId] as const;
  const eligQueryKey = ["admin", "provider-eligibility", organizationId] as const;

  const credentialsQuery = useQuery({
    queryKey: credQueryKey,
    queryFn: () => adminHttpApi.adminListProviderCredentials(organizationId),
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
  const eligibilityItems = eligibilityQuery.data ?? [];
  const busyId = verifyMutation.isPending
    ? verifyMutation.variables?.credentialId ?? null
    : null;

  return (
    <section className="rounded-xl border border-border bg-surface">
      <div className="border-b border-border px-5 py-3.5">
        <h2 className="text-sm font-semibold text-foreground">
          Hồ sơ năng lực & Chứng chỉ doanh nghiệp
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
            Tổ chức chưa nộp hồ sơ chứng chỉ nào.
          </p>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const isBusy = busyId === item.id;
              const expiryText = formatExpiryDate(item.expiresAt);
              const isExpired = item.effectiveStatus === "EXPIRED";
              const canApprove =
                item.effectiveStatus !== "VERIFIED" &&
                !isExpired &&
                item.documents.length > 0;
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-lg border border-border bg-surface-secondary/40 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        {item.credentialTypeName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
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
                          <span className={isExpired ? "font-medium text-destructive" : ""}>
                            Hết hạn: {expiryText}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Badge
                      variant={
                        item.effectiveStatus === "VERIFIED"
                          ? "success"
                          : item.effectiveStatus === "REJECTED" ||
                              item.effectiveStatus === "REVOKED" ||
                              item.effectiveStatus === "EXPIRED"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {STATUS_LABELS[item.effectiveStatus]}
                    </Badge>
                  </div>

                  <EvidenceDocumentsList
                    value={toSerializedDocs(item)}
                    organizationId={organizationId}
                  />

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      placeholder="Lý do (bắt buộc khi từ chối / thu hồi)"
                      value={reasons[item.id] ?? item.rejectionReason ?? ""}
                      disabled={isBusy}
                      onChange={(e) =>
                        setReasons((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy || !canApprove}
                        onClick={() => handleVerify(item.id, "VERIFIED")}
                      >
                        Duyệt
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleVerify(item.id, "REJECTED")}
                      >
                        Từ chối
                      </Button>
                      {item.status === "VERIFIED" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => handleVerify(item.id, "REVOKED")}
                        >
                          Thu hồi
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
