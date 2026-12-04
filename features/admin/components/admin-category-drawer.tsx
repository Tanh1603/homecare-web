"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  adminHttpApi,
  type CategoryRequirementPayload,
  type SaveServiceCategoryPayload,
} from "../api/admin.http";
import {
  AdminCategoryRequirementsSection,
  type RequirementDraft,
} from "./admin-category-requirements-section";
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
  type CredentialTypeItem,
} from "@/shared/api/service-categories";
import { Alert, AlertDescription } from "@/shared/ui/alert";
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
  // Capture the snapshot loaded when opening so background refetches never replace the editing version silently.
  const [loadedTarget, setLoadedTarget] = React.useState<AdminServiceCategoryItem | null>(
    () => editTarget
  );
  const initialThumbRef = React.useMemo(
    () => serializeInitialThumbnail(loadedTarget),
    [loadedTarget]
  );
  const initialReqsRef = React.useMemo(
    () => toInitialRequirements(loadedTarget),
    [loadedTarget]
  );

  const [thumbnailRefs, setThumbnailRefs] = React.useState(initialThumbRef);
  const [uploadingThumb, setUploadingThumb] = React.useState(false);
  const [requirements, setRequirements] = React.useState<RequirementDraft[]>(initialReqsRef);
  const [creatingType, setCreatingType] = React.useState(false);
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(null);
  const [reloadingLatest, setReloadingLatest] = React.useState(false);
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
    defaultValues: toFormValues(loadedTarget),
  });

  const riskLevelValue = useWatch({ control: form.control, name: "riskLevel" });
  const activeValue = useWatch({ control: form.control, name: "active" });

  const hasRequiredTechScope = requirements.some(
    (r) => r.targetScope === "TECHNICIAN" && r.required && Boolean(r.credentialTypeId)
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
    if (saveMutation.isPending || uploadingThumb || creatingType || reloadingLatest) return;
    cancelSessionUploads();
    onClose();
  }

  async function handleReloadLatest() {
    if (!loadedTarget) return;
    setReloadingLatest(true);
    try {
      const res = await adminHttpApi.listServiceCategories({
        q: loadedTarget.code,
        page: 1,
        size: 50,
      });
      const latest = res.items.find((item) => item.id === loadedTarget.id);
      if (!latest) {
        toast.error("Không tìm thấy phiên bản mới nhất của danh mục.");
        return;
      }
      setLoadedTarget(latest);
      form.reset(toFormValues(latest));
      setRequirements(toInitialRequirements(latest));
      setThumbnailRefs(serializeInitialThumbnail(latest));
      setConflictMessage(null);
      onSaved();
      toast.info("Đã tải phiên bản mới nhất của danh mục. Vui lòng rà soát trước khi lưu.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tải dữ liệu mới nhất."
      );
    } finally {
      setReloadingLatest(false);
    }
  }

  function handleThumbnailChange(nextSerialized: string) {
    const prevRefs = parseUploadedMediaRefs(thumbnailRefs);
    const nextRefs = parseUploadedMediaRefs(nextSerialized);
    const nextIds = new Set(
      nextRefs.map((item) => item.mediaId).filter((id): id is string => Boolean(id))
    );
    for (const item of nextRefs) {
      if (item.mediaId && item.mediaId !== loadedTarget?.thumbnailMediaId) {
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
        loadedTarget?.thumbnailMediaId || loadedTarget?.thumbnailUrl
      );
      const clearThumbnail = Boolean(loadedTarget && hadOriginalThumb && !parsedThumb);

      const basePayload: SaveServiceCategoryPayload = {
        name: values.name.trim(),
        description: values.description.trim() || null,
        iconName: values.iconName.trim() || null,
        displayOrder: Number(values.displayOrder),
        riskLevel: values.riskLevel,
        requirements: validReqs,
        minWorkmanshipDays: Number(values.minWorkmanshipDays),
        maxWorkmanshipDays: Number(values.maxWorkmanshipDays),
        defaultWorkmanshipDays: Number(values.defaultWorkmanshipDays),
        ...(typeof loadedTarget?.version === "number"
          ? { version: loadedTarget.version }
          : {}),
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

      if (loadedTarget) {
        return adminHttpApi.updateServiceCategory(loadedTarget.id, basePayload);
      }
      return adminHttpApi.createServiceCategory({
        ...basePayload,
        code: values.code.trim().toUpperCase(),
        active: values.active,
      });
    },
    onSuccess: () => {
      sessionMediaIdsRef.current.clear();
      setConflictMessage(null);
      toast.success(
        loadedTarget
          ? "Đã cập nhật danh mục dịch vụ."
          : "Đã tạo danh mục dịch vụ mới."
      );
      onSaved();
      onClose();
    },
    onError: (err) => {
      if (
        err instanceof GatewayApiError &&
        (err.status === 409 || err.errorCode === "CONFLICT")
      ) {
        const msg =
          "Danh mục vừa được quản trị viên khác cập nhật. Dữ liệu bạn đang nhập vẫn được giữ nguyên — hãy tải lại bản mới nhất để đối chiếu trước khi lưu.";
        setConflictMessage(msg);
        toast.error(msg);
        return;
      }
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
      title={loadedTarget ? "Chỉnh sửa danh mục dịch vụ" : "Tạo danh mục dịch vụ"}
      description={
        loadedTarget
          ? `Cập nhật thông tin hiển thị, mức độ rủi ro nội bộ, yêu cầu hồ sơ năng lực (chính sách v${loadedTarget.policyVersion ?? 1}) và khung bảo hành tay nghề.`
          : "Tạo danh mục dịch vụ kèm chính sách xác minh năng lực dùng chung cho đối tác, khách hàng và kỹ thuật viên."
      }
      isDirty={isDirty}
      saving={saveMutation.isPending}
      submitDisabled={
        uploadingThumb || reloadingLatest || (Boolean(activeValue) && hasRequiredTechScope)
      }
      submitLabel={loadedTarget ? "Lưu thay đổi" : "Tạo danh mục"}
      formId="admin-category-form"
      size="lg"
    >
      <form
        id="admin-category-form"
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {conflictMessage ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>{conflictMessage}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={reloadingLatest || saveMutation.isPending}
                onClick={() => void handleReloadLatest()}
              >
                {reloadingLatest ? "Đang tải..." : "Tải lại dữ liệu mới nhất"}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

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

        <AdminCategoryRequirementsSection
          credentialTypes={credentialTypes}
          credTypeMap={credTypeMap}
          loadingTypes={credTypesQuery.isPending}
          requirements={requirements}
          onChangeRequirements={setRequirements}
          riskLevelValue={riskLevelValue}
          activeValue={activeValue}
          hasRequiredTechScope={hasRequiredTechScope}
          onBusyChange={setCreatingType}
        />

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
