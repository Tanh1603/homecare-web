"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { adminHttpApi } from "../api/admin.http";
import {
  RISK_LEVEL_LABELS,
  type CategoryRiskLevel,
  type CredentialTargetScope,
  type CredentialTypeItem,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

const CRED_CODE_REGEX = /^[A-Z0-9_]{2,60}$/;

export interface RequirementDraft {
  key: string;
  credentialTypeId: string;
  targetScope: CredentialTargetScope;
  required: boolean;
  requiresExpiry: boolean;
}

export function AdminCategoryRequirementsSection({
  credentialTypes,
  credTypeMap,
  loadingTypes,
  requirements,
  onChangeRequirements,
  riskLevelValue,
  activeValue,
  hasRequiredTechScope,
  onBusyChange,
}: {
  credentialTypes: CredentialTypeItem[];
  credTypeMap: ReadonlyMap<string, CredentialTypeItem>;
  loadingTypes: boolean;
  requirements: RequirementDraft[];
  onChangeRequirements: React.Dispatch<React.SetStateAction<RequirementDraft[]>>;
  riskLevelValue: CategoryRiskLevel;
  activeValue: boolean;
  hasRequiredTechScope: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [showPolicyPreview, setShowPolicyPreview] = React.useState(false);
  const [showQuickCreate, setShowQuickCreate] = React.useState(false);
  const [quickName, setQuickName] = React.useState("");
  const [quickCode, setQuickCode] = React.useState("");
  const [quickScope, setQuickScope] =
    React.useState<CredentialTargetScope>("ORGANIZATION");
  const [quickRequiresExpiry, setQuickRequiresExpiry] = React.useState(true);
  const [quickErrors, setQuickErrors] = React.useState<{
    name?: string;
    code?: string;
  }>({});

  const effectiveRequiresQual = requirements.some(
    (r) => r.required && Boolean(r.credentialTypeId)
  );

  const createTypeMutation = useMutation({
    mutationFn: () =>
      adminHttpApi.createCredentialType({
        code: quickCode.trim().toUpperCase(),
        name: quickName.trim(),
        defaultTargetScope: quickScope,
        defaultRequiresExpiry: quickRequiresExpiry,
        active: true,
      }),
    onSuccess: (created) => {
      queryClient.setQueryData<CredentialTypeItem[]>(
        ["admin", "credential-types"],
        (prev = []) => [...prev, created]
      );
      void queryClient.invalidateQueries({
        queryKey: ["admin", "credential-types"],
      });
      onChangeRequirements((prev) => [
        ...prev,
        {
          key: `req-${Date.now()}-${prev.length}`,
          credentialTypeId: created.id,
          targetScope: created.defaultTargetScope,
          required: true,
          requiresExpiry: created.defaultRequiresExpiry,
        },
      ]);
      setQuickName("");
      setQuickCode("");
      setQuickErrors({});
      setShowQuickCreate(false);
      toast.success(`Đã tạo loại chứng chỉ "${created.name}".`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo loại chứng chỉ mới."
      );
    },
  });

  React.useEffect(() => {
    onBusyChange?.(createTypeMutation.isPending);
  }, [createTypeMutation.isPending, onBusyChange]);

  function addRequirementRow() {
    const used = new Set(
      requirements.map((r) => `${r.credentialTypeId}:${r.targetScope}`)
    );
    const candidate =
      credentialTypes.find(
        (ct) => !used.has(`${ct.id}:${ct.defaultTargetScope}`)
      ) ?? credentialTypes[0];
    onChangeRequirements((prev) => [
      ...prev,
      {
        key: `req-${Date.now()}-${prev.length}`,
        credentialTypeId: candidate?.id ?? "",
        targetScope: candidate?.defaultTargetScope ?? "ORGANIZATION",
        required: true,
        requiresExpiry: candidate?.defaultRequiresExpiry ?? true,
      },
    ]);
  }

  function updateRequirementRow(
    key: string,
    patch: Partial<RequirementDraft>
  ) {
    onChangeRequirements((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  function removeRequirementRow(key: string) {
    onChangeRequirements((prev) => prev.filter((row) => row.key !== key));
  }

  function handleQuickCreateSubmit() {
    const nextErrors: { name?: string; code?: string } = {};
    if (!quickName.trim()) {
      nextErrors.name = "Vui lòng nhập tên loại chứng chỉ.";
    }
    const normalizedCode = quickCode.trim().toUpperCase();
    if (!CRED_CODE_REGEX.test(normalizedCode)) {
      nextErrors.code =
        "Mã chỉ gồm chữ in hoa, số và dấu gạch dưới (2–60 ký tự).";
    }
    setQuickErrors(nextErrors);
    if (nextErrors.name || nextErrors.code) {
      return;
    }
    createTypeMutation.mutate();
  }

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Yêu cầu chứng chỉ năng lực
          </h3>
          <p className="text-xs text-muted-foreground">
            Chọn loại chứng chỉ tái sử dụng từ thư viện hoặc tạo nhanh tại chỗ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setShowQuickCreate((v) => !v)}
          >
            + Tạo loại chứng chỉ mới
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={addRequirementRow}
            disabled={loadingTypes}
          >
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Thêm
          </Button>
        </div>
      </div>

      {showQuickCreate ? (
        <div className="space-y-3 rounded-lg border border-dashed border-primary/40 bg-primary/5 p-3">
          <p className="text-xs font-semibold text-foreground">
            Tạo nhanh loại chứng chỉ tái sử dụng
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <FormField
              label="Tên loại chứng chỉ"
              htmlFor="qc-name"
              required
              error={quickErrors.name}
            >
              <Input
                id="qc-name"
                value={quickName}
                aria-invalid={Boolean(quickErrors.name)}
                onChange={(e) => {
                  setQuickName(e.target.value);
                  if (quickErrors.name) {
                    setQuickErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                placeholder="VD: Bảo hiểm trách nhiệm"
              />
            </FormField>
            <FormField
              label="Mã loại chứng chỉ"
              htmlFor="qc-code"
              required
              error={quickErrors.code}
            >
              <Input
                id="qc-code"
                value={quickCode}
                aria-invalid={Boolean(quickErrors.code)}
                onChange={(e) => {
                  setQuickCode(e.target.value.toUpperCase());
                  if (quickErrors.code) {
                    setQuickErrors((prev) => ({ ...prev, code: undefined }));
                  }
                }}
                placeholder="VD: LIABILITY_INSURANCE"
                className="font-mono uppercase"
              />
            </FormField>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <span>Phạm vi mặc định:</span>
                <NativeSelect
                  aria-label="Phạm vi mặc định loại chứng chỉ"
                  value={quickScope}
                  onChange={(e) =>
                    setQuickScope(e.target.value as CredentialTargetScope)
                  }
                  className="h-8 w-36 text-xs"
                >
                  <NativeSelectOption value="ORGANIZATION">
                    Doanh nghiệp
                  </NativeSelectOption>
                  <NativeSelectOption value="TECHNICIAN">
                    Kỹ thuật viên
                  </NativeSelectOption>
                </NativeSelect>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={quickRequiresExpiry}
                  onChange={(e) => setQuickRequiresExpiry(e.target.checked)}
                />
                <span>Mặc định yêu cầu hạn</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setShowQuickCreate(false);
                  setQuickErrors({});
                }}
              >
                Hủy
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={createTypeMutation.isPending}
                onClick={handleQuickCreateSubmit}
              >
                {createTypeMutation.isPending
                  ? "Đang tạo..."
                  : "Tạo & thêm vào danh mục"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {requirements.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Chưa có yêu cầu hồ sơ nào. Nhấn <strong>+ Thêm</strong> nếu danh mục
          này cần xác minh năng lực.
        </p>
      ) : (
        <div className="space-y-3">
          {requirements.map((row, idx) => (
            <div
              key={row.key}
              className="space-y-2.5 rounded-lg border border-border bg-surface-secondary/30 p-3"
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  <NativeSelect
                    aria-label={`Loại chứng chỉ yêu cầu ${idx + 1}`}
                    value={row.credentialTypeId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const matched = credTypeMap.get(nextId);
                      updateRequirementRow(row.key, {
                        credentialTypeId: nextId,
                        ...(matched
                          ? {
                              targetScope: matched.defaultTargetScope,
                              requiresExpiry: matched.defaultRequiresExpiry,
                            }
                          : {}),
                      });
                    }}
                  >
                    <NativeSelectOption value="">
                      Chọn loại chứng chỉ...
                    </NativeSelectOption>
                    {credentialTypes.map((ct) => (
                      <NativeSelectOption key={ct.id} value={ct.id}>
                        {ct.name} ({ct.code})
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>

                  <NativeSelect
                    aria-label={`Phạm vi áp dụng yêu cầu ${idx + 1}`}
                    value={row.targetScope}
                    onChange={(e) =>
                      updateRequirementRow(row.key, {
                        targetScope: e.target.value as CredentialTargetScope,
                      })
                    }
                  >
                    <NativeSelectOption value="ORGANIZATION">
                      Doanh nghiệp
                    </NativeSelectOption>
                    <NativeSelectOption value="TECHNICIAN">
                      Kỹ thuật viên
                    </NativeSelectOption>
                  </NativeSelect>
                </div>

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Xóa yêu cầu ${idx + 1}`}
                  onClick={() => removeRequirementRow(row.key)}
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5 text-foreground">
                  <input
                    type="checkbox"
                    checked={row.required}
                    onChange={(e) =>
                      updateRequirementRow(row.key, {
                        required: e.target.checked,
                      })
                    }
                  />
                  <span>Hồ sơ bắt buộc</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-foreground">
                  <input
                    type="checkbox"
                    checked={row.requiresExpiry}
                    onChange={(e) =>
                      updateRequirementRow(row.key, {
                        requiresExpiry: e.target.checked,
                      })
                    }
                  />
                  <span>Yêu cầu ngày hết hạn</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasRequiredTechScope ? (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Hồ sơ bắt buộc dành cho <strong>Kỹ thuật viên</strong> sẽ được kiểm
            tra và kích hoạt ở giai đoạn <strong>MVP-03.3</strong>. Trong
            MVP-03.1, danh mục có yêu cầu KTV bắt buộc chỉ có thể lưu ở trạng
            thái <strong>Tạm ngưng</strong>.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => setShowPolicyPreview((v) => !v)}
        >
          <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {showPolicyPreview
            ? "Ẩn chính sách cấu hình"
            : "Xem chính sách cấu hình"}
        </Button>

        {showPolicyPreview ? (
          <div className="mt-2.5 space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                Tóm tắt chính sách danh mục
              </span>
              <Badge
                variant={effectiveRequiresQual ? "outline" : "secondary"}
              >
                {effectiveRequiresQual
                  ? "Bắt buộc xác minh"
                  : "Không bắt buộc hồ sơ"}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              Mức rủi ro: <strong>{RISK_LEVEL_LABELS[riskLevelValue]}</strong> ·
              Trạng thái:{" "}
              <strong>{activeValue ? "Đang hoạt động" : "Tạm ngưng"}</strong>
            </p>
            {requirements.length > 0 ? (
              <ul className="space-y-1 text-muted-foreground">
                {requirements.map((r, i) => {
                  const ct = credTypeMap.get(r.credentialTypeId);
                  return (
                    <li key={r.key}>
                      {i + 1}. {ct?.name ?? "Chưa chọn"} ·{" "}
                      {r.targetScope === "ORGANIZATION"
                        ? "Doanh nghiệp"
                        : "Kỹ thuật viên"}{" "}
                      · {r.required ? "Bắt buộc" : "Tùy chọn"} ·{" "}
                      {r.requiresExpiry
                        ? "Có ngày hết hạn"
                        : "Không giới hạn ngày"}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                Đối tác có thể kích hoạt dịch vụ ngay sau khi cấu hình khu vực
                phục vụ.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
