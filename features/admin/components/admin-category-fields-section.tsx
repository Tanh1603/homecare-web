"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { adminHttpApi, type SaveCategoryFieldPayload } from "../api/admin.http";
import type {
  ServiceCategoryFieldItem,
  ServiceCategoryFieldOption,
  ServiceCategoryFieldType,
} from "@/shared/api/service-category-lookup";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

const FIELD_TYPE_LABELS: Readonly<Record<ServiceCategoryFieldType, string>> = {
  TEXT: "Văn bản (TEXT)",
  NUMBER: "Số (NUMBER)",
  BOOLEAN: "Có / Không (BOOLEAN)",
  SELECT: "Chọn 1 giá trị (SELECT)",
  MULTI_SELECT: "Chọn nhiều giá trị (MULTI_SELECT)",
};

interface FieldDraftState {
  id: string | null;
  code: string;
  label: string;
  helpText: string;
  fieldType: ServiceCategoryFieldType;
  required: boolean;
  filterable: boolean;
  unit: string;
  minValue: string;
  maxValue: string;
  maxLength: string;
  options: ServiceCategoryFieldOption[];
  version?: number;
}

const EMPTY_FIELD_DRAFT: FieldDraftState = {
  id: null,
  code: "",
  label: "",
  helpText: "",
  fieldType: "TEXT",
  required: false,
  filterable: true,
  unit: "",
  minValue: "",
  maxValue: "",
  maxLength: "",
  options: [{ value: "", label: "" }],
};

export interface AdminCategoryFieldsSectionProps {
  categoryId: string | null;
}

export function AdminCategoryFieldsSection({ categoryId }: AdminCategoryFieldsSectionProps) {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<FieldDraftState>(EMPTY_FIELD_DRAFT);

  const queryKey = React.useMemo(
    () => ["admin", "category-fields", categoryId ?? "new"] as const,
    [categoryId]
  );

  const fieldsQuery = useQuery({
    queryKey,
    queryFn: () => adminHttpApi.listCategoryFields(categoryId!),
    enabled: Boolean(categoryId),
    staleTime: 15_000,
  });

  React.useEffect(() => {
    setEditorOpen(false);
    setDraft(EMPTY_FIELD_DRAFT);
  }, [categoryId]);

  const invalidate = React.useCallback(() => {
    queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const saveMutation = useMutation({
    mutationFn: async (current: FieldDraftState) => {
      if (!categoryId) throw new Error("Missing categoryId");
      const isSelect = current.fieldType === "SELECT" || current.fieldType === "MULTI_SELECT";
      const cleanOptions = isSelect
        ? current.options
            .map((o) => ({ value: o.value.trim(), label: o.label.trim() }))
            .filter((o) => o.value || o.label)
        : [];
      const payload: SaveCategoryFieldPayload = {
        label: current.label.trim(),
        helpText: current.helpText.trim() || null,
        required: current.required,
        filterable: current.filterable,
        unit: current.unit.trim() || null,
        minValue: current.fieldType === "NUMBER" && current.minValue !== "" ? Number(current.minValue) : null,
        maxValue: current.fieldType === "NUMBER" && current.maxValue !== "" ? Number(current.maxValue) : null,
        maxLength: current.fieldType === "TEXT" && current.maxLength !== "" ? Number(current.maxLength) : null,
        options: cleanOptions,
      };
      if (current.id) {
        return adminHttpApi.updateCategoryField(categoryId, current.id, {
          ...payload,
          version: current.version,
        });
      }
      return adminHttpApi.createCategoryField(categoryId, {
        ...payload,
        code: current.code.trim().toLowerCase(),
        fieldType: current.fieldType,
      });
    },
    onSuccess: () => {
      toast.success(draft.id ? "Đã cập nhật trường thuộc tính" : "Đã thêm trường thuộc tính");
      setEditorOpen(false);
      setDraft(EMPTY_FIELD_DRAFT);
      invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể lưu trường thuộc tính");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ field, active }: { field: ServiceCategoryFieldItem; active: boolean }) =>
      adminHttpApi.updateCategoryFieldStatus(categoryId!, field.id, active, field.version),
    onSuccess: () => {
      toast.success("Đã cập nhật trạng thái trường");
      invalidate();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái trường");
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (fieldIds: string[]) => adminHttpApi.reorderCategoryFields(categoryId!, fieldIds),
    onSuccess: () => invalidate(),
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể sắp xếp lại trường");
    },
  });

  function openNew() {
    setDraft(EMPTY_FIELD_DRAFT);
    setEditorOpen(true);
  }

  function openEdit(field: ServiceCategoryFieldItem) {
    setDraft({
      id: field.id,
      code: field.code,
      label: field.label,
      helpText: field.helpText ?? "",
      fieldType: field.fieldType,
      required: field.required,
      filterable: field.filterable,
      unit: field.unit ?? "",
      minValue: field.minValue != null ? String(field.minValue) : "",
      maxValue: field.maxValue != null ? String(field.maxValue) : "",
      maxLength: field.maxLength != null ? String(field.maxLength) : "",
      options: field.options.length > 0 ? field.options : [{ value: "", label: "" }],
      version: field.version,
    });
    setEditorOpen(true);
  }

  function moveField(index: number, delta: -1 | 1) {
    const list = fieldsQuery.data ?? [];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const ids = list.map((f) => f.id);
    const tmp = ids[index];
    ids[index] = ids[targetIdx];
    ids[targetIdx] = tmp;
    reorderMutation.mutate(ids);
  }

  const fields = fieldsQuery.data ?? [];
  const isSelectType = draft.fieldType === "SELECT" || draft.fieldType === "MULTI_SELECT";

  return (
    <FormSection
      title="Trường thuộc tính động (MVP-04.3)"
      description="Định nghĩa thông số kỹ thuật riêng cho danh mục để nhà cung cấp khai báo và khách hàng lọc tìm kiếm."
    >
      {!categoryId ? (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
          Lưu danh mục trước để cấu hình các trường thuộc tính động cho danh mục này.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {fieldsQuery.isPending ? "Đang tải..." : `${fields.length}/30 trường`}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={openNew}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Thêm trường
            </Button>
          </div>

          {fields.length > 0 ? (
            <div className="space-y-2">
              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  className="flex flex-col gap-2 rounded-md border p-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-sm">{field.label}</span>
                      <Badge variant="outline" className="font-mono text-[10px]">{field.code}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{field.fieldType}</Badge>
                      {field.required ? <Badge variant="warning" className="text-[10px]">Bắt buộc</Badge> : null}
                      {field.filterable ? <Badge variant="outline" className="text-[10px]">Lọc tìm kiếm</Badge> : null}
                      {!field.active ? <Badge variant="destructive" className="text-[10px]">Ngưng dùng</Badge> : null}
                    </div>
                    {field.unit || field.helpText ? (
                      <p className="text-muted-foreground">
                        {field.unit ? `Đơn vị: ${field.unit}` : null}
                        {field.unit && field.helpText ? " · " : null}
                        {field.helpText}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Di chuyển ${field.label} lên`}
                      disabled={idx === 0 || reorderMutation.isPending}
                      onClick={() => moveField(idx, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Di chuyển ${field.label} xuống`}
                      disabled={idx === fields.length - 1 || reorderMutation.isPending}
                      onClick={() => moveField(idx, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => openEdit(field)}>
                      Sửa
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ field, active: !field.active })}
                    >
                      {field.active ? "Tắt" : "Bật"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Chưa có trường thuộc tính động nào cho danh mục này.</p>
          )}

          {editorOpen ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">
                  {draft.id ? `Chỉnh sửa trường (${draft.code})` : "Tạo trường thuộc tính mới"}
                </p>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditorOpen(false)}>
                  Đóng
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Mã trường (snake_case)" htmlFor="cat-field-code" required>
                  <Input
                    id="cat-field-code"
                    value={draft.code}
                    disabled={Boolean(draft.id)}
                    placeholder="capacity_btu"
                    onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
                  />
                </FormField>
                <FormField label="Nhãn hiển thị" htmlFor="cat-field-label" required>
                  <Input
                    id="cat-field-label"
                    value={draft.label}
                    placeholder="Công suất máy tối đa"
                    onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
                  />
                </FormField>
                <FormField label="Kiểu dữ liệu" htmlFor="cat-field-type" required>
                  <NativeSelect
                    id="cat-field-type"
                    value={draft.fieldType}
                    disabled={Boolean(draft.id)}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, fieldType: e.target.value as ServiceCategoryFieldType }))
                    }
                  >
                    {(Object.keys(FIELD_TYPE_LABELS) as ServiceCategoryFieldType[]).map((t) => (
                      <NativeSelectOption key={t} value={t}>
                        {FIELD_TYPE_LABELS[t]}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField label="Đơn vị (tùy chọn)" htmlFor="cat-field-unit">
                  <Input
                    id="cat-field-unit"
                    value={draft.unit}
                    placeholder="BTU / kg / W"
                    onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                  />
                </FormField>
              </div>
              <FormField label="Hướng dẫn nhập liệu" htmlFor="cat-field-help">
                <Input
                  id="cat-field-help"
                  value={draft.helpText}
                  placeholder="Mô tả ngắn hiển thị cho đối tác khi cấu hình dịch vụ"
                  onChange={(e) => setDraft((d) => ({ ...d, helpText: e.target.value }))}
                />
              </FormField>
              {draft.fieldType === "NUMBER" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Giá trị tối thiểu" htmlFor="cat-field-min">
                    <Input
                      id="cat-field-min"
                      type="number"
                      step="any"
                      value={draft.minValue}
                      onChange={(e) => setDraft((d) => ({ ...d, minValue: e.target.value }))}
                    />
                  </FormField>
                  <FormField label="Giá trị tối đa" htmlFor="cat-field-max">
                    <Input
                      id="cat-field-max"
                      type="number"
                      step="any"
                      value={draft.maxValue}
                      onChange={(e) => setDraft((d) => ({ ...d, maxValue: e.target.value }))}
                    />
                  </FormField>
                </div>
              ) : null}
              {draft.fieldType === "TEXT" ? (
                <FormField label="Độ dài tối đa (1–500)" htmlFor="cat-field-maxlen">
                  <Input
                    id="cat-field-maxlen"
                    type="number"
                    min={1}
                    max={500}
                    value={draft.maxLength}
                    onChange={(e) => setDraft((d) => ({ ...d, maxLength: e.target.value }))}
                  />
                </FormField>
              ) : null}
              {isSelectType ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">Danh sách lựa chọn</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft((d) => ({ ...d, options: [...d.options, { value: "", label: "" }] }))
                      }
                    >
                      + Tùy chọn
                    </Button>
                  </div>
                  {draft.options.map((opt, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <Input
                        placeholder="Mã (VD: R32)"
                        value={opt.value}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            options: d.options.map((item, i) =>
                              i === idx ? { ...item, value: e.target.value } : item
                            ),
                          }))
                        }
                      />
                      <Input
                        placeholder="Nhãn hiển thị (VD: Gas R32)"
                        value={opt.label}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            options: d.options.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          }))
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Xóa tùy chọn"
                        disabled={draft.options.length <= 1}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            options: d.options.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.required}
                    onChange={(e) => setDraft((d) => ({ ...d, required: e.target.checked }))}
                  />
                  Bắt buộc khi mở bán
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.filterable}
                    onChange={(e) => setDraft((d) => ({ ...d, filterable: e.target.checked }))}
                  />
                  Hiển thị trong bộ lọc khách hàng
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate(draft)}
                >
                  {saveMutation.isPending ? "Đang lưu..." : "Lưu trường"}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </FormSection>
  );
}
