"use client";

import * as React from "react";
import type { ServiceCategoryFieldItem } from "@/shared/api/service-categories";
import { FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

export function buildAttributesPayload(
  fields: readonly ServiceCategoryFieldItem[],
  values: Readonly<Record<string, unknown>>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (!field.active) continue;
    const raw = values[field.code];
    if (raw === undefined || raw === null) continue;
    switch (field.fieldType) {
      case "TEXT": {
        const s = typeof raw === "string" ? raw.trim() : String(raw).trim();
        if (s) out[field.code] = s;
        break;
      }
      case "NUMBER": {
        if (raw === "") break;
        const n = typeof raw === "number" ? raw : Number(raw);
        if (Number.isFinite(n)) out[field.code] = n;
        break;
      }
      case "BOOLEAN": {
        if (typeof raw === "boolean") out[field.code] = raw;
        break;
      }
      case "SELECT": {
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s) out[field.code] = s;
        break;
      }
      case "MULTI_SELECT": {
        if (Array.isArray(raw)) {
          const list = raw.map(String).filter((v) => v.trim().length > 0);
          if (list.length > 0) out[field.code] = list;
        }
        break;
      }
    }
  }
  return out;
}

export interface OrgServiceDynamicFieldsProps {
  fields: readonly ServiceCategoryFieldItem[];
  loading: boolean;
  values: Readonly<Record<string, unknown>>;
  onChange: (next: Record<string, unknown>) => void;
}

export function OrgServiceDynamicFields({
  fields,
  loading,
  values,
  onChange,
}: OrgServiceDynamicFieldsProps) {
  const activeFields = React.useMemo(
    () => fields.filter((f) => f.active),
    [fields]
  );

  if (!loading && activeFields.length === 0) {
    return null;
  }

  function setFieldValue(code: string, val: unknown) {
    const next = { ...values };
    if (val === undefined || val === null || val === "") {
      delete next[code];
    } else {
      next[code] = val;
    }
    onChange(next);
  }

  return (
    <FormSection
      title="Thông số kỹ thuật theo danh mục"
      description="Các thông tin chuyên môn giúp khách hàng lọc và chọn đúng gói dịch vụ."
    >
      {loading ? (
        <p className="text-xs text-muted-foreground">Đang tải cấu hình thuộc tính danh mục...</p>
      ) : (
        <div className="space-y-3">
          {activeFields.map((field) => {
            const inputId = `svc-attr-${field.code}`;
            const rawVal = values[field.code];
            const label = field.unit ? `${field.label} (${field.unit})` : field.label;

            if (field.fieldType === "NUMBER") {
              return (
                <FormField
                  key={field.id}
                  label={label}
                  htmlFor={inputId}
                  required={field.required}
                  hint={field.helpText ?? undefined}
                >
                  <Input
                    id={inputId}
                    type="number"
                    step="any"
                    min={field.minValue ?? undefined}
                    max={field.maxValue ?? undefined}
                    value={typeof rawVal === "number" || typeof rawVal === "string" ? String(rawVal) : ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setFieldValue(field.code, raw === "" ? undefined : Number(raw));
                    }}
                  />
                </FormField>
              );
            }

            if (field.fieldType === "BOOLEAN") {
              const selectVal =
                rawVal === true ? "true" : rawVal === false ? "false" : "";
              return (
                <FormField
                  key={field.id}
                  label={label}
                  htmlFor={inputId}
                  required={field.required}
                  hint={field.helpText ?? undefined}
                >
                  <NativeSelect
                    id={inputId}
                    value={selectVal}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFieldValue(field.code, v === "" ? undefined : v === "true");
                    }}
                  >
                    <NativeSelectOption value="">-- Chưa chọn --</NativeSelectOption>
                    <NativeSelectOption value="true">Có</NativeSelectOption>
                    <NativeSelectOption value="false">Không</NativeSelectOption>
                  </NativeSelect>
                </FormField>
              );
            }

            if (field.fieldType === "SELECT") {
              return (
                <FormField
                  key={field.id}
                  label={label}
                  htmlFor={inputId}
                  required={field.required}
                  hint={field.helpText ?? undefined}
                >
                  <NativeSelect
                    id={inputId}
                    value={typeof rawVal === "string" ? rawVal : ""}
                    onChange={(e) => setFieldValue(field.code, e.target.value || undefined)}
                  >
                    <NativeSelectOption value="">-- Chọn giá trị --</NativeSelectOption>
                    {field.options.map((opt) => (
                      <NativeSelectOption key={opt.value} value={opt.value}>
                        {opt.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </FormField>
              );
            }

            if (field.fieldType === "MULTI_SELECT") {
              const selected = Array.isArray(rawVal) ? rawVal.map(String) : [];
              return (
                <FormField
                  key={field.id}
                  label={label}
                  htmlFor={inputId}
                  required={field.required}
                  hint={field.helpText ?? undefined}
                >
                  <div id={inputId} className="flex flex-wrap gap-2 pt-1">
                    {field.options.map((opt) => {
                      const checked = selected.includes(opt.value);
                      return (
                        <label
                          key={opt.value}
                          className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...selected, opt.value]
                                : selected.filter((v) => v !== opt.value);
                              setFieldValue(field.code, next.length > 0 ? next : undefined);
                            }}
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </FormField>
              );
            }

            return (
              <FormField
                key={field.id}
                label={label}
                htmlFor={inputId}
                required={field.required}
                hint={field.helpText ?? undefined}
              >
                <Input
                  id={inputId}
                  type="text"
                  maxLength={field.maxLength ?? 500}
                  value={typeof rawVal === "string" ? rawVal : ""}
                  onChange={(e) => setFieldValue(field.code, e.target.value || undefined)}
                />
              </FormField>
            );
          })}
        </div>
      )}
    </FormSection>
  );
}
