"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { adminHttpApi, type SaveServiceCategoryPayload } from "../api/admin.http";
import {
  cancelMediaUpload,
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
} from "@/shared/api/media-upload";
import {
  CATEGORY_ICON_OPTIONS,
  type AdminServiceCategoryItem,
} from "@/shared/api/service-categories";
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
    requiresQualification: z.boolean(),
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
  requiresQualification: false,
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

function toFormValues(target: AdminServiceCategoryItem | null): CategoryFormValues {
  if (!target) return DEFAULT_VALUES;
  return {
    code: target.code,
    name: target.name,
    description: target.description ?? "",
    iconName: target.iconName ?? "wrench",
    displayOrder: String(target.displayOrder ?? 0),
    requiresQualification: Boolean(target.requiresQualification),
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
  const initialThumbRef = React.useMemo(
    () => serializeInitialThumbnail(editTarget),
    [editTarget]
  );
  const [thumbnailRefs, setThumbnailRefs] = React.useState(initialThumbRef);
  const [uploadingThumb, setUploadingThumb] = React.useState(false);
  const sessionMediaIdsRef = React.useRef(new Set<string>());

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: toFormValues(editTarget),
  });

  const requiresQual = useWatch({
    control: form.control,
    name: "requiresQualification",
  });
  const activeValue = useWatch({
    control: form.control,
    name: "active",
  });

  const thumbDirty = thumbnailRefs !== initialThumbRef;
  const isDirty = open && (form.formState.isDirty || thumbDirty);

  function cancelSessionUploads() {
    for (const mediaId of sessionMediaIdsRef.current) {
      void cancelMediaUpload(mediaId, { scope: "personal" });
    }
    sessionMediaIdsRef.current.clear();
  }

  function handleClose() {
    if (saveMutation.isPending || uploadingThumb) return;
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

  const saveMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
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
        requiresQualification: values.requiresQualification,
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
      title={editTarget ? "Chỉnh sửa danh mục dịch vụ" : "Thêm danh mục dịch vụ"}
      description={
        editTarget
          ? "Cập nhật tên hiển thị, ảnh đại diện, yêu cầu chứng chỉ và khung bảo hành tay nghề. Mã danh mục là bất biến."
          : "Tạo danh mục dịch vụ chuẩn hóa dùng chung cho đối tác, khách hàng và kỹ thuật viên."
      }
      isDirty={isDirty}
      saving={saveMutation.isPending}
      submitDisabled={uploadingThumb}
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
          title="Định danh & Hiển thị"
          description="Mã danh mục chuẩn IN_HOA_GACH_DUOI không thể thay đổi sau khi tạo."
        >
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
                placeholder="VD: SMART_LOCK_REPAIR"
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

          <FormField
            label="Tên danh mục"
            htmlFor="cat-name"
            required
            error={form.formState.errors.name?.message}
          >
            <Input
              id="cat-name"
              placeholder="VD: Sửa chữa khóa cửa thông minh"
              aria-invalid={Boolean(form.formState.errors.name)}
              {...form.register("name")}
            />
          </FormField>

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

        <FormSection
          title="Quy tắc nghiệp vụ & Bảo hành"
          description="Áp dụng khi đối tác tạo dịch vụ, gửi báo giá hoặc ghi nhận cam kết bảo hành tay nghề."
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

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Yêu cầu chứng chỉ chuyên môn"
              htmlFor="cat-qual"
            >
              <NativeSelect
                id="cat-qual"
                value={requiresQual ? "REQUIRED" : "OPTIONAL"}
                onChange={(e) =>
                  form.setValue("requiresQualification", e.target.value === "REQUIRED", {
                    shouldDirty: true,
                  })
                }
              >
                <NativeSelectOption value="OPTIONAL">Không bắt buộc</NativeSelectOption>
                <NativeSelectOption value="REQUIRED">
                  Bắt buộc xác minh chứng chỉ
                </NativeSelectOption>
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
                  <NativeSelectOption value="INACTIVE">Tạm ngưng</NativeSelectOption>
                </NativeSelect>
              </FormField>
            ) : null}
          </div>
        </FormSection>
      </form>
    </FormDrawer>
  );
}
