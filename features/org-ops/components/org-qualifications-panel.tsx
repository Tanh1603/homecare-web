"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Layers, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { orgOpsHttpApi } from "../api/org-ops.http";
import {
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
} from "@/shared/api/media-upload";
import type {
  CredentialDocumentSummary,
  CredentialItem,
  EffectiveRequirementStatus,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { FileUploader } from "@/shared/ui/file-uploader";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

const STATUS_LABELS: Record<EffectiveRequirementStatus, string> = {
  VERIFIED: "Đã xác minh",
  PENDING: "Chờ duyệt",
  REJECTED: "Từ chối",
  REVOKED: "Đã thu hồi",
  EXPIRED: "Hết hạn",
  MISSING: "Chưa nộp",
  BLOCKED: "Chưa hỗ trợ",
};

interface CredentialRequirementCard {
  credentialTypeId: string;
  credentialTypeCode: string;
  credentialTypeName: string;
  requiresExpiry: boolean;
  categories: Array<{ code: string; name: string; active: boolean }>;
  existing?: CredentialItem;
}

function serializeCredentialDocs(
  docs: CredentialDocumentSummary[],
  documentType: string,
  fallbackName: string
): string {
  if (!docs.length) return "";
  return serializeUploadedMediaRefs(
    docs.map((doc) => ({
      mediaId: doc.mediaId ?? undefined,
      documentType,
      fileName: doc.fileName ?? fallbackName,
      objectKey: doc.objectKey ?? doc.mediaId ?? doc.id,
      bucket: doc.bucket ?? "private-docs",
      contentType: doc.contentType ?? undefined,
    }))
  );
}

function toDateInputValue(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function toExpiryIso(dateStr?: string): string | null {
  const trimmed = dateStr?.trim();
  if (!trimmed) return null;
  return `${trimmed}T23:59:59Z`;
}

function formatDisplayDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("vi-VN");
}

export function OrgQualificationsPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const queryClient = useQueryClient();
  const [docDrafts, setDocDrafts] = React.useState<Record<string, string>>({});
  const [expiryDrafts, setExpiryDrafts] = React.useState<Record<string, string>>({});
  const [removingKey, setRemovingKey] = React.useState<string | null>(null);
  const [uploadingByType, setUploadingByType] = React.useState<Record<string, boolean>>({});

  const credQueryKey = ["org", organizationId, "credentials"] as const;
  const eligQueryKey = ["org", organizationId, "eligibility"] as const;

  const credentialsQuery = useQuery({
    queryKey: credQueryKey,
    queryFn: () => orgOpsHttpApi.listCurrentCredentials(organizationId),
  });

  const eligibilityQuery = useQuery({
    queryKey: eligQueryKey,
    queryFn: () => orgOpsHttpApi.listCurrentEligibility(organizationId),
  });

  const cards = React.useMemo<CredentialRequirementCard[]>(() => {
    const byType = new Map<string, CredentialRequirementCard>();
    const credsByType = new Map<string, CredentialItem>();
    for (const c of credentialsQuery.data ?? []) {
      credsByType.set(c.credentialTypeId, c);
    }

    for (const cat of eligibilityQuery.data ?? []) {
      for (const req of cat.requirements) {
        if (req.targetScope !== "ORGANIZATION") continue;
        const existingCard = byType.get(req.credentialTypeId);
        if (existingCard) {
          if (!existingCard.categories.some((c) => c.code === cat.categoryCode)) {
            existingCard.categories.push({
              code: cat.categoryCode,
              name: cat.categoryName,
              active: cat.active,
            });
          }
          existingCard.requiresExpiry = existingCard.requiresExpiry || req.requiresExpiry;
        } else {
          byType.set(req.credentialTypeId, {
            credentialTypeId: req.credentialTypeId,
            credentialTypeCode: req.credentialTypeCode,
            credentialTypeName: req.credentialTypeName,
            requiresExpiry: req.requiresExpiry,
            categories: [
              { code: cat.categoryCode, name: cat.categoryName, active: cat.active },
            ],
            existing: credsByType.get(req.credentialTypeId),
          });
        }
      }
    }

    for (const cred of credentialsQuery.data ?? []) {
      if (!byType.has(cred.credentialTypeId)) {
        byType.set(cred.credentialTypeId, {
          credentialTypeId: cred.credentialTypeId,
          credentialTypeCode: cred.credentialTypeCode,
          credentialTypeName: cred.credentialTypeName,
          requiresExpiry: Boolean(cred.expiresAt),
          categories: (cred.requiredByCategoryCodes ?? []).map((code) => ({
            code,
            name: code,
            active: false,
          })),
          existing: cred,
        });
      }
    }

    return Array.from(byType.values());
  }, [credentialsQuery.data, eligibilityQuery.data]);

  const submitMutation = useMutation({
    mutationFn: (vars: {
      credentialTypeId: string;
      expiresAt?: string | null;
      evidenceRefs: string;
    }) =>
      orgOpsHttpApi.submitCurrentCredential(
        organizationId,
        vars.credentialTypeId,
        {
          expiresAt: vars.expiresAt ?? null,
          evidenceRefs: vars.evidenceRefs,
        }
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData<CredentialItem[]>(credQueryKey, (prev = []) => {
        const exists = prev.some((it) => it.id === updated.id);
        return exists
          ? prev.map((it) => (it.id === updated.id ? updated : it))
          : [...prev, updated];
      });
      void queryClient.invalidateQueries({ queryKey: eligQueryKey });
      setDocDrafts((prev) => ({
        ...prev,
        [updated.credentialTypeId]: serializeCredentialDocs(
          updated.documents,
          updated.credentialTypeCode,
          updated.credentialTypeName
        ),
      }));
      toast.success("Đã gửi chứng chỉ để Admin xét duyệt.");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể gửi chứng chỉ.");
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (vars: {
      card: CredentialRequirementCard;
      objectKey: string;
      remaining: ReturnType<typeof parseUploadedMediaRefs>;
      nextSerialized: string;
    }) => {
      if (vars.remaining.length > 0) {
        const expDate =
          expiryDrafts[vars.card.credentialTypeId] ??
          toDateInputValue(vars.card.existing?.expiresAt);
        const updated = await orgOpsHttpApi.submitCurrentCredential(
          organizationId,
          vars.card.credentialTypeId,
          {
            expiresAt: toExpiryIso(expDate),
            evidenceRefs: vars.nextSerialized,
          }
        );
        return { kind: "updated" as const, updated, vars };
      }
      if (vars.card.existing) {
        await orgOpsHttpApi.deleteCurrentCredential(
          organizationId,
          vars.card.existing.id
        );
      }
      await orgOpsHttpApi.deleteOrganizationEvidence(organizationId, vars.objectKey);
      return { kind: "deleted" as const, vars };
    },
    onSuccess: (result) => {
      const typeId = result.vars.card.credentialTypeId;
      if (result.kind === "updated") {
        queryClient.setQueryData<CredentialItem[]>(credQueryKey, (prev = []) =>
          prev.map((it) => (it.id === result.updated.id ? result.updated : it))
        );
        setDocDrafts((prev) => ({
          ...prev,
          [typeId]: serializeCredentialDocs(
            result.updated.documents,
            result.updated.credentialTypeCode,
            result.updated.credentialTypeName
          ),
        }));
        toast.success("Đã gỡ tệp chứng chỉ.");
      } else {
        queryClient.setQueryData<CredentialItem[]>(credQueryKey, (prev = []) =>
          prev.filter((it) => it.credentialTypeId !== typeId)
        );
        setDocDrafts((prev) => {
          const copy = { ...prev };
          delete copy[typeId];
          return copy;
        });
        toast.success("Đã xóa chứng chỉ và thu hồi tệp đính kèm.");
      }
      void queryClient.invalidateQueries({ queryKey: eligQueryKey });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể gỡ tệp chứng chỉ.");
    },
    onSettled: () => setRemovingKey(null),
  });

  function persistCredential(card: CredentialRequirementCard, refs: string) {
    const trimmedRefs = refs.trim();
    if (!trimmedRefs) {
      toast.error("Vui lòng tải lên ít nhất 1 tệp chứng chỉ.");
      return;
    }
    const expDate =
      expiryDrafts[card.credentialTypeId] ??
      toDateInputValue(card.existing?.expiresAt);
    if (card.requiresExpiry && !expDate) {
      toast.error(`Vui lòng chọn ngày hết hạn cho "${card.credentialTypeName}".`);
      return;
    }
    submitMutation.mutate({
      credentialTypeId: card.credentialTypeId,
      expiresAt: toExpiryIso(expDate),
      evidenceRefs: trimmedRefs,
    });
  }

  function handleRemoveFile(
    card: CredentialRequirementCard,
    objectKey: string,
    currentSerialized: string
  ) {
    const currentRefs = parseUploadedMediaRefs(currentSerialized);
    const remaining = currentRefs.filter((item) => item.objectKey !== objectKey);
    const nextSerialized = serializeUploadedMediaRefs(remaining);
    setRemovingKey(objectKey);
    removeMutation.mutate({ card, objectKey, remaining, nextSerialized });
  }

  const loadError =
    credentialsQuery.error instanceof Error
      ? credentialsQuery.error.message
      : credentialsQuery.isError
        ? "Không thể tải danh sách chứng chỉ."
        : eligibilityQuery.error instanceof Error
          ? eligibilityQuery.error.message
          : eligibilityQuery.isError
            ? "Không thể tải yêu cầu năng lực theo danh mục."
            : null;

  return (
    <Card id="qualifications" className="space-y-4 p-5 scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            Hồ sơ chứng chỉ doanh nghiệp (Tái sử dụng theo danh mục)
          </h2>
        </div>
        <span className="text-xs text-muted-foreground">
          Một chứng chỉ hợp lệ tự động áp dụng cho tất cả danh mục có cùng yêu cầu.
        </span>
      </div>

      {loadError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (credentialsQuery.isError) void credentialsQuery.refetch();
                if (eligibilityQuery.isError) void eligibilityQuery.refetch();
              }}
            >
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {credentialsQuery.isPending || eligibilityQuery.isPending ? (
        <div
          className="grid gap-4 lg:grid-cols-2"
          role="status"
          aria-busy="true"
          aria-label="Đang tải chứng chỉ"
        >
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-lg border border-border p-4"
            >
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      ) : eligibilityQuery.isError ? null : cards.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Hiện chưa có danh mục nào yêu cầu chứng chỉ năng lực từ doanh nghiệp.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {cards.map((card) => {
            const cred = card.existing;
            const status: EffectiveRequirementStatus = cred?.effectiveStatus ?? "MISSING";
            const savedSerialized = cred
              ? serializeCredentialDocs(
                  cred.documents,
                  card.credentialTypeCode,
                  card.credentialTypeName
                )
              : "";
            const draft = docDrafts[card.credentialTypeId] ?? savedSerialized;
            const expiryValue =
              expiryDrafts[card.credentialTypeId] ??
              toDateInputValue(cred?.expiresAt);
            const isUploading = Boolean(uploadingByType[card.credentialTypeId]);
            const isSaving =
              (submitMutation.isPending &&
                submitMutation.variables?.credentialTypeId === card.credentialTypeId) ||
              (removeMutation.isPending &&
                removeMutation.variables?.card.credentialTypeId ===
                  card.credentialTypeId);

            return (
              <div
                key={card.credentialTypeId}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-secondary/40 p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        {card.credentialTypeName}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                          {card.credentialTypeCode}
                        </code>
                        {card.categories.length > 1 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                            <Layers className="h-3 w-3" aria-hidden="true" />
                            Áp dụng {card.categories.length} danh mục
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Badge
                      variant={
                        status === "VERIFIED"
                          ? "success"
                          : status === "REJECTED" ||
                              status === "REVOKED" ||
                              status === "EXPIRED"
                            ? "destructive"
                            : "outline"
                      }
                      className="shrink-0 text-[11px]"
                    >
                      {STATUS_LABELS[status]}
                    </Badge>
                  </div>

                  {card.categories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {card.categories.map((cat) => (
                        <Badge
                          key={cat.code}
                          variant="secondary"
                          className="text-[11px] font-normal"
                        >
                          {cat.name}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  {cred?.rejectionReason ? (
                    <p className="text-xs text-destructive">
                      Lý do: {cred.rejectionReason}
                    </p>
                  ) : null}

                  {cred?.expiresAt && status === "EXPIRED" ? (
                    <p className="text-xs font-medium text-destructive">
                      Chứng chỉ đã hết hạn từ {formatDisplayDate(cred.expiresAt)}. Vui lòng nộp bản gia hạn mới.
                    </p>
                  ) : null}

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`expiry-${card.credentialTypeId}`}
                      className="flex items-center gap-1.5 text-xs font-medium text-foreground"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>
                        Ngày hết hạn {card.requiresExpiry ? "(bắt buộc)" : "(tùy chọn)"}
                      </span>
                    </label>
                    <Input
                      id={`expiry-${card.credentialTypeId}`}
                      type="date"
                      value={expiryValue}
                      disabled={isSaving}
                      onChange={(e) =>
                        setExpiryDrafts((prev) => ({
                          ...prev,
                          [card.credentialTypeId]: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>

                  <FileUploader
                    value={draft}
                    showFileList={false}
                    onChange={(next) => {
                      setDocDrafts((prev) => ({
                        ...prev,
                        [card.credentialTypeId]: next,
                      }));
                    }}
                    purpose="PRIVATE_DOCUMENT"
                    organizationId={organizationId}
                    scope="org"
                    documentType={card.credentialTypeCode}
                    inputLabel={`Chọn tệp ${card.credentialTypeName}`}
                    buttonLabel="Tải tệp chứng chỉ"
                    onUploadingChange={(uploading) =>
                      setUploadingByType((prev) => ({
                        ...prev,
                        [card.credentialTypeId]: uploading,
                      }))
                    }
                    disabled={isSaving}
                  />

                  <EvidenceDocumentsList
                    organizationId={organizationId}
                    value={draft}
                    emptyText="Chưa có tệp chứng chỉ nào."
                    onRemove={(objectKey) =>
                      handleRemoveFile(card, objectKey, draft)
                    }
                    removingKey={removingKey}
                    disabled={isSaving || isUploading}
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!draft.trim() || isSaving || isUploading}
                  onClick={() => persistCredential(card, draft)}
                >
                  {isSaving
                    ? "Đang gửi..."
                    : isUploading
                      ? "Đang tải tệp..."
                      : cred
                        ? "Cập nhật & gửi duyệt lại"
                        : "Gửi duyệt chứng chỉ"}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
