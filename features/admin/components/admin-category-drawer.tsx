"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  adminHttpApi,
  type CategoryRequirementPayload,
  type SaveServiceCategoryPayload,
} from "../api/admin.http";
import {
  cancelMediaUpload,
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
} from "@/shared/api/media-upload";
import {
  CATEGORY_ICON_OPTIONS,
  RISK_LEVEL_LABELS,
  type AdminServiceCategoryItem,
  type CategoryRiskLevel,
  type CredentialTargetScope,
  type CredentialTypeItem,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FileUploader } from "@/shared/ui/file-uploader";
import {
  FormDrawer,
  FormField,
  FormSection,
  focusFirstInvalidField,
} from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Textarea } from "@/shared/ui/textarea";

const CODE_REGEX = /^[A-Z0-9_]{2,50}$/;
const CRED_CODE_REGEX = /^[A-Z0-9_]{2,60}$/;

interface RequirementDraft {
  key: string;
  credentialTypeId: string;
  targetScope: CredentialTargetScope;
  required: boolean;
  requiresExpiry: boolean;
}

const categoryFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => CODE_REGEX.test(v), {
        message: "Mã danh mục chỉ gồm chữ in hoa, số và dấu gạch dưới (2–50 ký tự).",
      }),
    name: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập tên danh mục.")
      .max(120, "Tên danh mục tối đa 120 ký tự."),
    description: z.string().max(500, "Mô tả tối đa 500 ký tự."),
    iconName: z.string().trim().max(60),
    displayOrder: z.string(),
    riskLevel: z.enum(["LOW", "MEDIUM", "HIGH"]),
    minWorkmanshipDays: z.string(),
    maxWorkmanshipDays: z.string(),
    defaultWorkmanshipDays: z.string(),
    active: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const order = Number(data.displayOrder);
    if (!Number.isInteger(order) || order < 0 || order > 9999) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["displayOrder"],
        message: "Thứ tự hiển thị phải là số nguyên từ 0 đến 9999.",
      });
    }
    const min = Number(data.minWorkmanshipDays);
    const max = Number(data.maxWorkmanshipDays);
    const def = Number(data.defaultWorkmanshipDays);
    if (!Number.isInteger(min) || min < 0 || min > 3650) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minWorkmanshipDays"],
        message: "Tối thiểu từ 0 đến 3650 ngày.",
      });
    }
    if (!Number.isInteger(max) || max < min || max > 3650) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxWorkmanshipDays"],
        message: "Tối đa phải >= tối thiểu và <= 3650 ngày.",
      });
    }
    if (!Number.isInteger(def) || def < min || def > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["defaultWorkmanshipDays"],
        message: "Mặc định phải nằm trong khoảng [tối thiểu, tối đa].",
      });
    }
  });

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

const DEFAULT_VALUES: CategoryFormValues = {
  code: "",
  name: "",
  description: "",
  iconName: "wrench",
  displayOrder: "10",
  riskLevel: "LOW",
  minWorkmanshipDays: "7",
  maxWorkmanshipDays: "90",
  defaultWorkmanshipDays: "30",
  active: true,
};

function serializeInitialThumbnail(target: AdminServiceCategoryItem | null): string {
  if (!target || (!target.thumbnailMediaId && !target.thumbnailUrl)) {
    return "";
  }
  return serializeUploadedMediaRefs([
    {
      mediaId: target.thumbnailMediaId ?? undefined,
      documentType: "PUBLIC_IMAGE",
      fileName: target.name,
      objectKey: target.thumbnailUrl ?? target.code,
      bucket: "public-catalog",
      publicUrl: target.thumbnailUrl ?? undefined,
    },
  ]);
}

function toInitialRequirements(target: AdminServiceCategoryItem | null): RequirementDraft[] {
  if (!target?.requirements?.length) {
    return [];
  }
  return target.requirements.map((r, idx) => ({
    key: r.id || `req-${idx}-${r.credentialTypeId}`,
    credentialTypeId: r.credentialTypeId,
    targetScope: r.targetScope,
    required: r.required,
    requiresExpiry: r.requiresExpiry,
  }));
}

function toFormValues(target: AdminServiceCategoryItem | null): CategoryFormValues {
  if (!target) return DEFAULT_VALUES;
  return {
    code: target.code,
    name: target.name,
    description: target.description ?? "",
    iconName: target.iconName ?? "wrench",
    displayOrder: String(target.displayOrder ?? 0),
    riskLevel: target.riskLevel ?? (target.requiresQualification ? "HIGH" : "LOW"),
    minWorkmanshipDays: String(target.minWorkmanshipDays),
    maxWorkmanshipDays: String(target.maxWorkmanshipDays),
    defaultWorkmanshipDays: String(target.defaultWorkmanshipDays),
    active: Boolean(target.active),
  };
}

export function AdminCategoryDrawer({
  open,
  editTarget,
  onClose,
  onSaved,
}: {
  open: boolean;
  editTarget: AdminServiceCategoryItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <AdminCategoryDrawerInner
      key={`${open ? "open" : "closed"}-${editTarget?.id ?? "new"}`}
      open={open}
      editTarget={editTarget}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function AdminCategoryDrawerInner({
  open,
  editTarget,
  onClose,
  onSaved,
}: {
  open: boolean;
  editTarget: AdminServiceCategoryItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const initialThumbRef = React.useMemo(
    () => serializeInitialThumbnail(editTarget),
    [editTarget]
  );
  const initialReqsRef = React.useMemo(
    () => toInitialRequirements(editTarget),
    [editTarget]
  );

  const [thumbnailRefs, setThumbnailRefs] = React.useState(initialThumbRef);
  const [uploadingThumb, setUploadingThumb] = React.useState(false);
  const [requirements, setRequirements] = React.useState<RequirementDraft[]>(initialReqsRef);
  const [showPolicyPreview, setShowPolicyPreview] = React.useState(false);
  const [showQuickCreate, setShowQuickCreate] = React.useState(false);
  const [quickName, setQuickName] = React.useState("");
  const [quickCode, setQuickCode] = React.useState("");
  const [quickScope, setQuickScope] = React.useState<CredentialTargetScope>("ORGANIZATION");
  const [quickRequiresExpiry, setQuickRequiresExpiry] = React.useState(true);
  const sessionMediaIdsRef = React.useRef(new Set<string>());

  const credTypesQuery = useQuery({
    queryKey: ["admin", "credential-types"] as const,
    queryFn: () => adminHttpApi.listCredentialTypes({ active: true }),
    enabled: open,
  });

  const credentialTypes = React.useMemo(
    () => credTypesQuery.data ?? [],
    [credTypesQuery.data]
  );
  const credTypeMap = React.useMemo(() => {
    const m = new Map<string, CredentialTypeItem>();
    for (const ct of credentialTypes) {
      m.set(ct.id, ct);
    }
    return m;
  }, [credentialTypes]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: toFormValues(editTarget),
  });

  const riskLevelValue = useWatch({ control: form.control, name: "riskLevel" });
  const activeValue = useWatch({ control: form.control, name: "active" });

  const hasRequiredTechScope = requirements.some(
    (r) => r.targetScope === "TECHNICIAN" && r.required && Boolean(r.credentialTypeId)
  );
  const effectiveRequiresQual = requirements.some(
    (r) => r.required && Boolean(r.credentialTypeId)
  );

  const reqsDirty =
    JSON.stringify(
      requirements.map((r) => ({
        credentialTypeId: r.credentialTypeId,
        targetScope: r.targetScope,
        required: r.required,
        requiresExpiry: r.requiresExpiry,
      }))
    ) !==
    JSON.stringify(
      initialReqsRef.map((r) => ({
        credentialTypeId: r.credentialTypeId,
        targetScope: r.targetScope,
        required: r.required,
        requiresExpiry: r.requiresExpiry,
      }))
    );

  const thumbDirty = thumbnailRefs !== initialThumbRef;
  const isDirty = open && (form.formState.isDirty || thumbDirty || reqsDirty);

  function cancelSessionUploads() {
    for (const mediaId of sessionMediaIdsRef.current) {
      void cancelMediaUpload(mediaId, { scope: "personal" });
    }
    sessionMediaIdsRef.current.clear();
  }

  function handleClose() {
    if (saveMutation.isPending || uploadingThumb || createTypeMutation.isPending) return;
    cancelSessionUploads();
    onClose();
  }

  function handleThumbnailChange(nextSerialized: string) {
    const prevRefs = parseUploadedMediaRefs(thumbnailRefs);
    const nextRefs = parseUploadedMediaRefs(nextSerialized);
    const nextIds = new Set(
      nextRefs.map((item) => item.mediaId).filter((id): id is string => Boolean(id))
    );
    for (const item of nextRefs) {
      if (item.mediaId && item.mediaId !== editTarget?.thumbnailMediaId) {
        sessionMediaIdsRef.current.add(item.mediaId);
      }
    }
    for (const prev of prevRefs) {
      if (
        prev.mediaId &&
        !nextIds.has(prev.mediaId) &&
        sessionMediaIdsRef.current.has(prev.mediaId)
      ) {
        sessionMediaIdsRef.current.delete(prev.mediaId);
      }
    }
    setThumbnailRefs(nextSerialized);
  }

  function addRequirementRow() {
    const used = new Set(
      requirements.map((r) => `${r.credentialTypeId}:${r.targetScope}`)
    );
    const candidate =
      credentialTypes.find((ct) => !used.has(`${ct.id}:${ct.defaultTargetScope}`)) ??
      credentialTypes[0];
    setRequirements((prev) => [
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

  function updateRequirementRow(key: string, patch: Partial<RequirementDraft>) {
    setRequirements((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  function removeRequirementRow(key: string) {
    setRequirements((prev) => prev.filter((row) => row.key !== key));
  }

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
      setRequirements((prev) => [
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
      setShowQuickCreate(false);
      toast.success(`Đã tạo loại chứng chỉ "${created.name}".`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo loại chứng chỉ mới."
      );
    },
  });

  function handleQuickCreateSubmit() {
    const normalizedCode = quickCode.trim().toUpperCase();
    if (!quickName.trim()) {
      toast.error("Vui lòng nhập tên loại chứng chỉ.");
      return;
    }
    if (!CRED_CODE_REGEX.test(normalizedCode)) {
      toast.error("Mã loại chứng chỉ chỉ gồm chữ in hoa, số và dấu gạch dưới (2–60 ký tự).");
      return;
    }
    createTypeMutation.mutate();
  }

  const saveMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const validReqs: CategoryRequirementPayload[] = [];
      const dedup = new Set<string>();
      for (let i = 0; i < requirements.length; i++) {
        const r = requirements[i];
        if (!r.credentialTypeId) {
          throw new Error("Vui lòng chọn loại chứng chỉ cho tất cả dòng yêu cầu.");
        }
        const dedupKey = `${r.credentialTypeId}:${r.targetScope}`;
        if (dedup.has(dedupKey)) {
          throw new Error("Không được cấu hình trùng loại chứng chỉ trong cùng một phạm vi.");
        }
        dedup.add(dedupKey);
        validReqs.push({
          credentialTypeId: r.credentialTypeId,
          targetScope: r.targetScope,
          required: r.required,
          requiresExpiry: r.requiresExpiry,
          displayOrder: i + 1,
        });
      }

      if (values.active && hasRequiredTechScope) {
        throw new Error(
          "Chưa thể kích hoạt danh mục có hồ sơ bắt buộc dành cho Kỹ thuật viên ở MVP-03.1. Vui lòng chọn Tạm ngưng hoặc chuyển sang Doanh nghiệp."
        );
      }

      const parsedThumb = parseUploadedMediaRefs(thumbnailRefs)[0];
      const hadOriginalThumb = Boolean(
        editTarget?.thumbnailMediaId || editTarget?.thumbnailUrl
      );
      const clearThumbnail = Boolean(editTarget && hadOriginalThumb && !parsedThumb);

      const basePayload: SaveServiceCategoryPayload = {
        name: values.name.trim(),
        description: values.description.trim() || null,
        iconName: values.iconName.trim() || null,
        displayOrder: Number(values.displayOrder),
        requiresQualification: validReqs.some((r) => r.required),
        riskLevel: values.riskLevel,
        requirements: validReqs,
        minWorkmanshipDays: Number(values.minWorkmanshipDays),
        maxWorkmanshipDays: Number(values.maxWorkmanshipDays),
        defaultWorkmanshipDays: Number(values.defaultWorkmanshipDays),
        ...(parsedThumb
          ? {
              thumbnailMediaId: parsedThumb.mediaId ?? null,
              thumbnailUrl: parsedThumb.publicUrl ?? null,
              clearThumbnail: false,
            }
          : clearThumbnail
            ? { clearThumbnail: true, thumbnailMediaId: null, thumbnailUrl: null }
            : {}),
      };

      if (editTarget) {
        return adminHttpApi.updateServiceCategory(editTarget.id, basePayload);
      }
      return adminHttpApi.createServiceCategory({
        ...basePayload,
        code: values.code.trim().toUpperCase(),
        active: values.active,
      });
    },
    onSuccess: () => {
      sessionMediaIdsRef.current.clear();
      toast.success(
        editTarget
          ? "Đã cập nhật danh mục dịch vụ."
          : "Đã tạo danh mục dịch vụ mới."
      );
      onSaved();
      onClose();
    },
    onError: (err) => {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể lưu danh mục dịch vụ. Vui lòng thử lại."
      );
    },
  });

  const handleSubmit = form.handleSubmit(
    (values) => {
      if (uploadingThumb || saveMutation.isPending) return;
      saveMutation.mutate(values);
    },
    () => {
      focusFirstInvalidField(
        document.getElementById("admin-category-form") as HTMLFormElement | null
      );
    }
  );

  return (
    <FormDrawer
      open={open}
      onClose={handleClose}
      title={editTarget ? "Chỉnh sửa danh mục dịch vụ" : "Tạo danh mục dịch vụ"}
      description={
        editTarget
          ? "Cập nhật thông tin hiển thị, mức độ rủi ro nội bộ, yêu cầu hồ sơ năng lực và khung bảo hành tay nghề."
          : "Tạo danh mục dịch vụ kèm chính sách xác minh năng lực dùng chung cho đối tác, khách hàng và kỹ thuật viên."
      }
      isDirty={isDirty}
      saving={saveMutation.isPending}
      submitDisabled={uploadingThumb || (Boolean(activeValue) && hasRequiredTechScope)}
      submitLabel={editTarget ? "Lưu thay đổi" : "Tạo danh mục"}
      formId="admin-category-form"
      size="lg"
    >
      <form
        id="admin-category-form"
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <FormSection
          title="Thông tin chung"
          description="Mã danh mục chuẩn IN_HOA_GACH_DUOI là bất biến sau khi tạo."
        >
          <FormField
            label="Tên danh mục"
            htmlFor="cat-name"
            required
            error={form.formState.errors.name?.message}
          >
            <Input
              id="cat-name"
              placeholder="VD: Lắp đặt & bảo trì điện mặt trời"
              aria-invalid={Boolean(form.formState.errors.name)}
              {...form.register("name")}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Mã danh mục"
              htmlFor="cat-code"
              required
              error={form.formState.errors.code?.message}
            >
              <Input
                id="cat-code"
                disabled={Boolean(editTarget)}
                placeholder="VD: SOLAR_PANEL_CARE"
                className="font-mono uppercase"
                aria-invalid={Boolean(form.formState.errors.code)}
                {...form.register("code")}
              />
            </FormField>

            <FormField
              label="Thứ tự hiển thị"
              htmlFor="cat-order"
              required
              error={form.formState.errors.displayOrder?.message}
            >
              <Input
                id="cat-order"
                type="number"
                min={0}
                max={9999}
                aria-invalid={Boolean(form.formState.errors.displayOrder)}
                {...form.register("displayOrder")}
              />
            </FormField>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-foreground">
              Mức độ rủi ro nội bộ
            </legend>
            <div className="flex flex-wrap gap-2">
              {(["LOW", "MEDIUM", "HIGH"] as const satisfies readonly CategoryRiskLevel[]).map(
                (level) => {
                  const selected = riskLevelValue === level;
                  return (
                    <label
                      key={level}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <input
                        type="radio"
                        name="riskLevel"
                        value={level}
                        checked={selected}
                        onChange={() =>
                          form.setValue("riskLevel", level, { shouldDirty: true })
                        }
                        className="accent-primary"
                      />
                      <span>{RISK_LEVEL_LABELS[level]}</span>
                    </label>
                  );
                }
              )}
            </div>
          </fieldset>

          <FormField
            label="Mô tả ngắn"
            htmlFor="cat-description"
            error={form.formState.errors.description?.message}
          >
            <Textarea
              id="cat-description"
              rows={2}
              placeholder="Phạm vi dịch vụ chính thuộc danh mục này..."
              aria-invalid={Boolean(form.formState.errors.description)}
              {...form.register("description")}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Biểu tượng đại diện" htmlFor="cat-icon">
              <NativeSelect id="cat-icon" {...form.register("iconName")}>
                {editTarget?.iconName &&
                !CATEGORY_ICON_OPTIONS.some((opt) => opt.value === editTarget.iconName) ? (
                  <NativeSelectOption value={editTarget.iconName}>
                    {editTarget.iconName} (hiện tại)
                  </NativeSelectOption>
                ) : null}
                {CATEGORY_ICON_OPTIONS.map((opt) => (
                  <NativeSelectOption key={opt.value} value={opt.value}>
                    {opt.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>

            {!editTarget ? (
              <FormField label="Trạng thái ban đầu" htmlFor="cat-active">
                <NativeSelect
                  id="cat-active"
                  value={activeValue ? "ACTIVE" : "INACTIVE"}
                  onChange={(e) =>
                    form.setValue("active", e.target.value === "ACTIVE", {
                      shouldDirty: true,
                    })
                  }
                >
                  <NativeSelectOption value="ACTIVE">Đang hoạt động</NativeSelectOption>
                  <NativeSelectOption value="INACTIVE">Tạm ngưng (Nháp)</NativeSelectOption>
                </NativeSelect>
              </FormField>
            ) : null}
          </div>

          <FormField
            label="Ảnh thumbnail danh mục (tùy chọn)"
            htmlFor="cat-thumbnail"
            hint="Ảnh công khai JPG/PNG/WebP tối đa 5MB qua Media Service."
          >
            <FileUploader
              value={thumbnailRefs}
              onChange={handleThumbnailChange}
              purpose="PUBLIC_IMAGE"
              scope="personal"
              accept="image/jpeg,image/png,image/webp"
              allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
              maxSizeMb={5}
              maxFiles={1}
              multiple={false}
              cancelOnRemove
              buttonLabel="Tải ảnh danh mục"
              formatLabel="JPG, PNG hoặc WebP · tối đa 5MB"
              onUploadingChange={setUploadingThumb}
            />
          </FormField>
        </FormSection>

        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Qualification requirements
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
                disabled={credTypesQuery.isPending}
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
                <FormField label="Tên loại chứng chỉ" htmlFor="qc-name" required>
                  <Input
                    id="qc-name"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="VD: Bảo hiểm trách nhiệm"
                  />
                </FormField>
                <FormField label="Mã loại chứng chỉ" htmlFor="qc-code" required>
                  <Input
                    id="qc-code"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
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
                      <NativeSelectOption value="ORGANIZATION">Doanh nghiệp</NativeSelectOption>
                      <NativeSelectOption value="TECHNICIAN">Kỹ thuật viên</NativeSelectOption>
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
                    onClick={() => setShowQuickCreate(false)}
                  >
                    Hủy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={createTypeMutation.isPending}
                    onClick={handleQuickCreateSubmit}
                  >
                    {createTypeMutation.isPending ? "Đang tạo..." : "Tạo & thêm vào danh mục"}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {requirements.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              Chưa có yêu cầu hồ sơ nào. Nhấn <strong>+ Thêm</strong> nếu danh mục này cần xác minh năng lực.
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
                        <NativeSelectOption value="">Chọn loại chứng chỉ...</NativeSelectOption>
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
                        <NativeSelectOption value="ORGANIZATION">Doanh nghiệp</NativeSelectOption>
                        <NativeSelectOption value="TECHNICIAN">Kỹ thuật viên</NativeSelectOption>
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
                          updateRequirementRow(row.key, { required: e.target.checked })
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
                Hồ sơ bắt buộc dành cho <strong>Kỹ thuật viên</strong> sẽ được kiểm tra và kích hoạt ở giai đoạn <strong>MVP-03.3</strong>. Trong MVP-03.1, danh mục có yêu cầu KTV bắt buộc chỉ có thể lưu ở trạng thái <strong>Tạm ngưng</strong>.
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
              {showPolicyPreview ? "Ẩn chính sách cấu hình" : "Xem chính sách cấu hình"}
            </Button>

            {showPolicyPreview ? (
              <div className="mt-2.5 space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    Tóm tắt chính sách danh mục
                  </span>
                  <Badge variant={effectiveRequiresQual ? "outline" : "secondary"}>
                    {effectiveRequiresQual ? "Bắt buộc xác minh" : "Không bắt buộc hồ sơ"}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Mức rủi ro: <strong>{RISK_LEVEL_LABELS[riskLevelValue]}</strong> · Trạng thái:{" "}
                  <strong>{activeValue ? "Đang hoạt động" : "Tạm ngưng"}</strong>
                </p>
                {requirements.length > 0 ? (
                  <ul className="space-y-1 text-muted-foreground">
                    {requirements.map((r, i) => {
                      const ct = credTypeMap.get(r.credentialTypeId);
                      return (
                        <li key={r.key}>
                          {i + 1}. {ct?.name ?? "Chưa chọn"} ·{" "}
                          {r.targetScope === "ORGANIZATION" ? "Doanh nghiệp" : "Kỹ thuật viên"} ·{" "}
                          {r.required ? "Bắt buộc" : "Tùy chọn"} ·{" "}
                          {r.requiresExpiry ? "Có ngày hết hạn" : "Không giới hạn ngày"}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">
                    Đối tác có thể kích hoạt dịch vụ ngay sau khi cấu hình khu vực phục vụ.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </section>

        <FormSection
          title="Khung bảo hành tay nghề"
          description="Áp dụng khi đối tác tạo dịch vụ, gửi báo giá hoặc ghi nhận cam kết bảo hành."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              label="Bảo hành tối thiểu (ngày)"
              htmlFor="cat-warr-min"
              required
              error={form.formState.errors.minWorkmanshipDays?.message}
            >
              <Input
                id="cat-warr-min"
                type="number"
                min={0}
                max={3650}
                aria-invalid={Boolean(form.formState.errors.minWorkmanshipDays)}
                {...form.register("minWorkmanshipDays")}
              />
            </FormField>

            <FormField
              label="Bảo hành tối đa (ngày)"
              htmlFor="cat-warr-max"
              required
              error={form.formState.errors.maxWorkmanshipDays?.message}
            >
              <Input
                id="cat-warr-max"
                type="number"
                min={0}
                max={3650}
                aria-invalid={Boolean(form.formState.errors.maxWorkmanshipDays)}
                {...form.register("maxWorkmanshipDays")}
              />
            </FormField>

            <FormField
              label="Mặc định (ngày)"
              htmlFor="cat-warr-default"
              required
              error={form.formState.errors.defaultWorkmanshipDays?.message}
            >
              <Input
                id="cat-warr-default"
                type="number"
                min={0}
                max={3650}
                aria-invalid={Boolean(form.formState.errors.defaultWorkmanshipDays)}
                {...form.register("defaultWorkmanshipDays")}
              />
            </FormField>
          </div>
        </FormSection>
      </form>
    </FormDrawer>
  );
}
