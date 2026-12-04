"use client";

import * as React from "react";
import type {
  OfferingCompatibilityMode,
  OfferingDeviceAttributeRule,
  OfferingDeviceCompatibilitySpec,
} from "../api/org-ops.adapter";
import type { ServiceCategoryFieldItem } from "@/shared/api/service-categories";
import { FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

const DEVICE_TYPE_OPTIONS = [
  { code: "AIR_CONDITIONER", label: "Máy lạnh / Điều hòa" },
  { code: "WASHING_MACHINE", label: "Máy giặt" },
  { code: "REFRIGERATOR", label: "Tủ lạnh" },
  { code: "WATER_HEATER", label: "Máy nước nóng" },
  { code: "WATER_PURIFIER", label: "Máy lọc nước" },
  { code: "ELECTRICAL", label: "Hệ thống điện" },
  { code: "PLUMBING", label: "Hệ thống nước" },
  { code: "OTHER_APPLIANCE", label: "Thiết bị gia dụng khác" },
] as const;

const LINKABLE_SPEC_MAP: Readonly<
  Record<string, { specKey: string; label: string; expectedUnits?: readonly string[] }>
> = {
  capacity_btu: {
    specKey: "cooling_capacity_btu",
    label: "Giới hạn theo công suất (BTU)",
    expectedUnits: ["BTU"],
  },
  load_capacity_kg: {
    specKey: "load_capacity_kg",
    label: "Giới hạn theo khối lượng (kg)",
    expectedUnits: ["KG"],
  },
  inverter_supported: { specKey: "inverter", label: "Ràng buộc theo hỗ trợ Inverter" },
  refrigerant_types: { specKey: "refrigerant", label: "Giới hạn theo loại gas hỗ trợ" },
};

export interface OrgServiceCompatibilitySectionProps {
  mode: OfferingCompatibilityMode;
  spec: OfferingDeviceCompatibilitySpec;
  categoryFields: readonly ServiceCategoryFieldItem[];
  onChangeMode: (nextMode: OfferingCompatibilityMode) => void;
  onChangeSpec: (nextSpec: OfferingDeviceCompatibilitySpec) => void;
}

export function OrgServiceCompatibilitySection({
  mode,
  spec,
  categoryFields,
  onChangeMode,
  onChangeSpec,
}: OrgServiceCompatibilitySectionProps) {
  const [brandsDraft, setBrandsDraft] = React.useState<string | null>(null);
  const displayBrands = brandsDraft ?? spec.supportedBrands.join(", ");

  const linkableFields = React.useMemo(
    () => categoryFields.filter((f) => f.active && Boolean(LINKABLE_SPEC_MAP[f.code])),
    [categoryFields]
  );

  const numericFields = React.useMemo(
    () => categoryFields.filter((f) => f.active && f.fieldType === "NUMBER"),
    [categoryFields]
  );

  function toggleDeviceType(code: string, checked: boolean) {
    const nextTypes = checked
      ? Array.from(new Set([...spec.supportedDeviceTypes, code]))
      : spec.supportedDeviceTypes.filter((t) => t !== code);
    onChangeSpec({ ...spec, supportedDeviceTypes: nextTypes });
  }

  function handleBrandsBlur(raw: string) {
    const brands = Array.from(
      new Set(
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    setBrandsDraft(null);
    onChangeSpec({ ...spec, supportedBrands: brands });
  }

  function toggleLinkedFieldRule(field: ServiceCategoryFieldItem, checked: boolean) {
    const mapping = LINKABLE_SPEC_MAP[field.code];
    if (!mapping) return;
    const withoutRule = spec.attributeRules.filter(
      (r) => r.specKey !== mapping.specKey && r.linkedFieldCode !== field.code
    );
    if (!checked) {
      onChangeSpec({ ...spec, attributeRules: withoutRule });
      return;
    }
    const comparator =
      field.fieldType === "NUMBER"
        ? "LTE_LINKED"
        : field.fieldType === "BOOLEAN"
          ? "BOOLEAN_SUPPORTED_BY_LINKED"
          : "IN_LINKED";
    const rule: OfferingDeviceAttributeRule = {
      specKey: mapping.specKey,
      linkedFieldCode: field.code,
      comparator,
    };
    onChangeSpec({ ...spec, attributeRules: [...withoutRule, rule] });
  }

  function updatePairedRangeRule(
    specKey: string,
    fallbackFieldCode: string,
    useRange: boolean,
    minCode?: string | null,
    maxCode?: string | null
  ) {
    const withoutRule = spec.attributeRules.filter((r) => r.specKey !== specKey);
    const nextRule: OfferingDeviceAttributeRule = useRange
      ? {
          specKey,
          comparator: "RANGE_LINKED",
          minLinkedFieldCode: minCode || undefined,
          maxLinkedFieldCode: maxCode || undefined,
        }
      : {
          specKey,
          linkedFieldCode: fallbackFieldCode,
          comparator: "LTE_LINKED",
        };
    onChangeSpec({ ...spec, attributeRules: [...withoutRule, nextRule] });
  }

  return (
    <FormSection
      title="Phạm vi thiết bị tương thích (MVP-04.4)"
      description="Tùy chọn giới hạn loại thiết bị, hãng hoặc tái sử dụng thông số danh mục làm điều kiện đối chiếu khi đặt lịch."
    >
      <FormField label="Chế độ tương thích thiết bị" htmlFor="svc-compat-mode">
        <NativeSelect
          id="svc-compat-mode"
          value={mode}
          onChange={(e) => onChangeMode(e.target.value as OfferingCompatibilityMode)}
        >
          <NativeSelectOption value="NOT_APPLICABLE">Áp dụng chung (không giới hạn thiết bị)</NativeSelectOption>
          <NativeSelectOption value="ALL_OF_SUPPORTED_TYPES">Theo loại thiết bị đã chọn</NativeSelectOption>
          <NativeSelectOption value="RESTRICTED">Giới hạn theo hãng & thông số kỹ thuật</NativeSelectOption>
        </NativeSelect>
      </FormField>

      {mode !== "NOT_APPLICABLE" ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium">Loại thiết bị áp dụng *</span>
            <div className="flex flex-wrap gap-2">
              {DEVICE_TYPE_OPTIONS.map((dt) => {
                const checked = spec.supportedDeviceTypes.includes(dt.code);
                return (
                  <label
                    key={dt.code}
                    className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleDeviceType(dt.code, e.target.checked)}
                    />
                    {dt.label}
                  </label>
                );
              })}
            </div>
          </div>

          {mode === "RESTRICTED" ? (
            <>
              <FormField
                label="Hãng hỗ trợ (cách nhau bởi dấu phẩy, để trống nếu hỗ trợ mọi hãng)"
                htmlFor="svc-compat-brands"
              >
                <Input
                  id="svc-compat-brands"
                  placeholder="VD: Daikin, Panasonic, LG"
                  value={displayBrands}
                  onChange={(e) => setBrandsDraft(e.target.value)}
                  onBlur={(e) => handleBrandsBlur(e.target.value)}
                />
              </FormField>

              {linkableFields.length > 0 ? (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium">
                    Liên kết điều kiện từ thông số danh mục (không cần nhập lại)
                  </span>
                  <div className="space-y-1.5">
                    {linkableFields.map((field) => {
                      const mapping = LINKABLE_SPEC_MAP[field.code];
                      const activeRule = spec.attributeRules.find(
                        (r) =>
                          r.specKey === mapping.specKey ||
                          r.linkedFieldCode === field.code ||
                          r.minLinkedFieldCode === field.code ||
                          r.maxLinkedFieldCode === field.code
                      );
                      const checked = Boolean(activeRule);
                      const isPairedRange =
                        activeRule?.comparator === "RANGE_LINKED" ||
                        Boolean(activeRule?.minLinkedFieldCode || activeRule?.maxLinkedFieldCode);
                      return (
                        <div key={field.id} className="space-y-2 rounded-md border px-2.5 py-1.5 text-xs">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => toggleLinkedFieldRule(field, e.target.checked)}
                            />
                            <span>
                              {mapping.label} (liên kết trường{" "}
                              <code className="rounded bg-muted px-1 py-0.5 text-[10px]">
                                {field.label}
                              </code>
                              )
                            </span>
                          </label>
                          {checked && field.fieldType === "NUMBER" ? (() => {
                            const fieldUnit = field.unit?.trim().toUpperCase() ?? "";
                            if (!fieldUnit) return null;
                            if (mapping.expectedUnits && !mapping.expectedUnits.includes(fieldUnit)) {
                              return null;
                            }
                            const compatibleNumericFields = numericFields.filter((nf) => {
                              const nfUnit = nf.unit?.trim().toUpperCase() ?? "";
                              return Boolean(nfUnit) && nfUnit === fieldUnit;
                            });
                            if (compatibleNumericFields.length < 2) return null;
                            return (
                              <div className="space-y-2 pl-5 pt-1">
                                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground">
                                  <input
                                    type="checkbox"
                                    checked={isPairedRange}
                                    onChange={(e) =>
                                      updatePairedRangeRule(
                                        mapping.specKey,
                                        field.code,
                                        e.target.checked,
                                        undefined,
                                        undefined
                                      )
                                    }
                                  />
                                  <span>Giới hạn theo khoảng min/max từ 2 thông số ({field.unit})</span>
                                </label>
                                {isPairedRange ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <NativeSelect
                                      aria-label={`Trường tối thiểu cho ${mapping.specKey}`}
                                      value={activeRule?.minLinkedFieldCode ?? ""}
                                      onChange={(e) =>
                                        updatePairedRangeRule(
                                          mapping.specKey,
                                          field.code,
                                          true,
                                          e.target.value || undefined,
                                          activeRule?.maxLinkedFieldCode
                                        )
                                      }
                                    >
                                      <NativeSelectOption value="">-- Chọn thông số tối thiểu --</NativeSelectOption>
                                      {compatibleNumericFields.map((nf) => (
                                        <NativeSelectOption key={nf.id} value={nf.code}>
                                          Min: {nf.label} ({nf.unit})
                                        </NativeSelectOption>
                                      ))}
                                    </NativeSelect>
                                    <NativeSelect
                                      aria-label={`Trường tối đa cho ${mapping.specKey}`}
                                      value={activeRule?.maxLinkedFieldCode ?? ""}
                                      onChange={(e) =>
                                        updatePairedRangeRule(
                                          mapping.specKey,
                                          field.code,
                                          true,
                                          activeRule?.minLinkedFieldCode,
                                          e.target.value || undefined
                                        )
                                      }
                                    >
                                      <NativeSelectOption value="">-- Chọn thông số tối đa --</NativeSelectOption>
                                      {compatibleNumericFields.map((nf) => (
                                        <NativeSelectOption key={nf.id} value={nf.code}>
                                          Max: {nf.label} ({nf.unit})
                                        </NativeSelectOption>
                                      ))}
                                    </NativeSelect>
                                  </div>
                                ) : null}
                              </div>
                            );
                          })() : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </FormSection>
  );
}
