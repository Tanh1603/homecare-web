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
import {
  buildCategoryLookup,
  CREDENTIAL_STATUS_META,
  getCredentialExpiryNotice,
  resolveServiceCategoryName,
  serializeCredentialDocuments,
  toDateInputValue,
  useActiveServiceCategories,
  type CredentialItem,
  type EffectiveRequirementStatus,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { CredentialHistoryList } from "@/shared/ui/credential-history-list";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { FileUploader } from "@/shared/ui/file-uploader";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

interface CredentialRequirementCard {
  credentialTypeId: string;
  credentialTypeCode: string;
  credentialTypeName: string;
  requiresExpiry: boolean;
  categories: Array<{ code: string; name: string; active: boolean }>;
  existing?: CredentialItem;
}

function toExpiryIso(dateStr?: string): string | null {
  const trimmed = dateStr?.trim();
  if (!trimmed) return null;
  return `${trimmed}T23:59:59Z`;
}

export function OrgQualificationsPanel({
  organizationId,
  technicianId,
  embedded = false,
  onPendingStateChange,
}: {
  organizationId: string;
  technicianId?: string;
  embedded?: boolean;
  onPendingStateChange?: (state: { hasUnsavedDrafts: boolean; isUploading: boolean }) => void;
}) {
  const queryClient = useQueryClient();
  const [docDrafts, setDocDrafts] = React.useState<Record<string, string>>({});
  const [expiryDrafts, setExpiryDrafts] = React.useState<Record<string, string>>({});
  const [removingKey, setRemovingKey] = React.useState<string | null>(null);
  const [uploadingByType, setUploadingByType] = React.useState<Record<string, boolean>>({});
  const targetScope = technicianId ? "TECHNICIAN" : "ORGANIZATION";

  const { data: activeCategories = [] } = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(activeCategories),
    [activeCategories]
  );

  const credQueryKey = technicianId
    ? (["org", organizationId, "technician-credentials", technicianId] as const)
    : (["org", organizationId, "credentials"] as const);
  const eligQueryKey = technicianId
    ? (["org", organizationId, "technician-eligibility", technicianId] as const)
    : (["org", organizationId, "eligibility"] as const);

  const credentialsQuery = useQuery({
    queryKey: credQueryKey,
    queryFn: () =>
      technicianId
        ? orgOpsHttpApi.listOrgTechnicianCredentials(organizationId, technicianId)
        : orgOpsHttpApi.listCurrentCredentials(organizationId),
  });

  const eligibilityQuery = useQuery({
    queryKey: eligQueryKey,
    queryFn: () =>
      technicianId
        ? orgOpsHttpApi.listOrgTechnicianEligibility(organizationId, technicianId)
        : orgOpsHttpApi.listCurrentEligibility(organizationId),
  });

  const cards = React.useMemo<CredentialRequirementCard[]>(() => {
    const byType = new Map<string, CredentialRequirementCard>();
    const credsByType = new Map<string, CredentialItem>();
    for (const c of credentialsQuery.data ?? []) {
      credsByType.set(c.credentialTypeId, c);
    }

    for (const cat of eligibilityQuery.data ?? []) {
      for (const req of cat.requirements) {
        if (req.targetScope !== targetScope) continue;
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
            name: resolveServiceCategoryName(code, categoryLookup),
            active: false,
          })),
          existing: cred,
        });
      }
    }

    return Array.from(byType.values());
  }, [credentialsQuery.data, eligibilityQuery.data, targetScope, categoryLookup]);

  const isAnyUploading = React.useMemo(
    () => Object.values(uploadingByType).some(Boolean),
    [uploadingByType]
  );

  const hasUnsavedDrafts = React.useMemo(
    () =>
      cards.some((card) => {
        const cred = card.existing;
        const savedSerialized = cred
          ? serializeCredentialDocuments(
              cred.documents,
              card.credentialTypeCode,
              card.credentialTypeName
            )
          : "";
        const savedExpiry = toDateInputValue(cred?.expiresAt);
        const curDoc = docDrafts[card.credentialTypeId];
        const curExpiry = expiryDrafts[card.credentialTypeId];
        const docDirty = curDoc !== undefined && curDoc !== savedSerialized;
        const expDirty = curExpiry !== undefined && curExpiry !== savedExpiry;
        return docDirty || expDirty;
      }),
    [cards, docDrafts, expiryDrafts]
  );

  React.useEffect(() => {
    onPendingStateChange?.({ hasUnsavedDrafts, isUploading: isAnyUploading });
  }, [hasUnsavedDrafts, isAnyUploading, onPendingStateChange]);

  const submitMutation = useMutation({
    mutationFn: (vars: {
      credentialTypeId: string;
      expiresAt?: string | null;
      evidenceRefs: string;
    }) =>
      technicianId
        ? orgOpsHttpApi.submitOrgTechnicianCredential(
            organizationId,
            technicianId,
            vars.credentialTypeId,
            {
              expiresAt: vars.expiresAt ?? null,
              evidenceRefs: vars.evidenceRefs,
            }
          )
        : orgOpsHttpApi.submitCurrentCredential(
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
      if (technicianId) {
        void queryClient.invalidateQueries({ queryKey: ["org", organizationId, "eligibility"] });
      }
      setDocDrafts((prev) => {
        const next = { ...prev };
        delete next[updated.credentialTypeId];
        return next;
      });
      setExpiryDrafts((prev) => {
        const next = { ...prev };
        delete next[updated.credentialTypeId];
        return next;
      });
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
      removedMediaId?: string;
    }) => {
      const cred = vars.card.existing;
      if (cred) {
        if (technicianId) {
          await orgOpsHttpApi.deleteOrgTechnicianCredential(organizationId, technicianId, cred.id);
        } else {
          await orgOpsHttpApi.deleteCurrentCredential(organizationId, cred.id);
        }
      }
      if (!vars.removedMediaId) {
        await orgOpsHttpApi.deleteOrganizationEvidence(organizationId, vars.objectKey);
      }
      return vars;
    },
    onSuccess: (vars) => {
      const typeId = vars.card.credentialTypeId;
      queryClient.setQueryData<CredentialItem[]>(credQueryKey, (prev = []) =>
        prev.filter((it) => it.credentialTypeId !== typeId)
      );
      setDocDrafts((prev) => {
        const copy = { ...prev };
        delete copy[typeId];
        return copy;
      });
      toast.success("Đã rút hồ sơ đang chờ duyệt.");
      void queryClient.invalidateQueries({ queryKey: eligQueryKey });
      if (technicianId) {
        void queryClient.invalidateQueries({ queryKey: ["org", organizationId, "eligibility"] });
      }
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
    const removed = currentRefs.find((item) => item.objectKey === objectKey);
    const remaining = currentRefs.filter((item) => item.objectKey !== objectKey);
    const nextSerialized = serializeUploadedMediaRefs(remaining);
    const cred = card.existing;
    // Rely strictly on backend-authoritative deletable flag so resubmitted PENDING records with prior review history stay protected.
    const canDeleteDraft = Boolean(
      cred && cred.deletable === true && remaining.length === 0
    );
    if (canDeleteDraft) {
      setRemovingKey(objectKey);
      removeMutation.mutate({
        card,
        objectKey,
        removedMediaId: removed?.mediaId,
      });
      return;
    }
    setDocDrafts((prev) => ({
      ...prev,
      [card.credentialTypeId]: nextSerialized,
    }));
    if (remaining.length === 0 && cred) {
      toast.info(
        "Hồ sơ đã có lịch sử xét duyệt nên không thể xóa hoàn toàn. Vui lòng tải tệp mới và nhấn Cập nhật & gửi duyệt lại."
      );
    }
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

  const content = (
    <>
      <div className="space-y-1">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          {embedded ? (
            <h3 className="min-w-0 text-sm font-semibold text-foreground">
              {technicianId
                ? "Chứng chỉ hành nghề Kỹ thuật viên"
                : "Hồ sơ chứng chỉ doanh nghiệp (Tái sử dụng theo danh mục)"}
            </h3>
          ) : (
            <h2 className="min-w-0 text-sm font-semibold text-foreground">
              {technicianId
                ? "Chứng chỉ hành nghề Kỹ thuật viên"
                : "Hồ sơ chứng chỉ doanh nghiệp (Tái sử dụng theo danh mục)"}
            </h2>
          )}
        </div>
        {!technicianId ? (
          <p className="text-xs text-muted-foreground">
            Một chứng chỉ hợp lệ tự động áp dụng cho tất cả danh mục có cùng yêu cầu.
          </p>
        ) : null}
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
          className={embedded ? "grid min-w-0 gap-4" : "grid min-w-0 gap-4 lg:grid-cols-2"}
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
          {technicianId
            ? "Chuyên môn hiện tại của kỹ thuật viên chưa yêu cầu chứng chỉ cá nhân bắt buộc."
            : "Hiện chưa có danh mục nào yêu cầu chứng chỉ năng lực từ doanh nghiệp."}
        </p>
      ) : (
        <div className={embedded ? "grid min-w-0 gap-4" : "grid min-w-0 gap-4 lg:grid-cols-2"}>
          {cards.map((card) => {
            const cred = card.existing;
            const status: EffectiveRequirementStatus = cred?.effectiveStatus ?? "MISSING";
            const statusMeta = CREDENTIAL_STATUS_META[status];
            const expiryNotice = getCredentialExpiryNotice(cred?.expiresAt, status);
            const savedSerialized = cred
              ? serializeCredentialDocuments(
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
                className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-border bg-surface-secondary/40 p-4"
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="wrap-break-word text-sm font-semibold text-foreground">
                        {card.credentialTypeName}
                      </p>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <code className="max-w-full break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {card.credentialTypeCode}
                        </code>
                        {card.categories.length > 1 ? (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                            <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                            Áp dụng {card.categories.length} danh mục
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Badge
                      variant={statusMeta.badgeVariant}
                      className="shrink-0 whitespace-nowrap text-xs"
                    >
                      {statusMeta.label}
                    </Badge>
                  </div>

                  {card.categories.length > 0 ? (
                    <div className="flex min-w-0 flex-wrap gap-1.5">
                      {card.categories.map((cat) => (
                        <Badge
                          key={cat.code}
                          variant="secondary"
                          className="max-w-full whitespace-normal text-left text-xs font-normal"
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

                  {expiryNotice ? (
                    <p
                      className={
                        expiryNotice.severity === "destructive"
                          ? "text-xs font-medium text-destructive"
                          : "text-xs font-medium text-amber-700 dark:text-amber-400"
                      }
                    >
                      {expiryNotice.message}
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
                  className="w-full sm:w-auto sm:self-start"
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

                {cred ? (
                  <CredentialHistoryList
                    queryKey={
                      technicianId
                        ? ["org", organizationId, "technician-credential-history", technicianId, cred.id]
                        : ["org", organizationId, "credential-history", cred.id]
                    }
                    fetchHistory={() =>
                      technicianId
                        ? orgOpsHttpApi.listOrgTechnicianCredentialHistory(
                            organizationId,
                            technicianId,
                            cred.id
                          )
                        : orgOpsHttpApi.listCurrentCredentialHistory(organizationId, cred.id)
                    }
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-3">{content}</div>;
  }

  return (
    <Card id="qualifications" className="space-y-4 p-5 scroll-mt-20">
      {content}
    </Card>
  );
}
