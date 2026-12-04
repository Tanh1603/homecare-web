"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { OrgTechnicianItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { getServiceCategoryLabel } from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import {
  AccountProvisioningStep,
  type ProvisionedAccountInfo,
} from "@/features/organizations/components/account-provisioning-step";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/shared/ui/combobox";
import { FormDrawer, FormField, FormSection } from "@/shared/ui/form-drawer";
import { OrgQualificationsPanel } from "./org-qualifications-panel";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

export function TechnicianFormDrawer(props: {
  organizationId: string;
  open: boolean;
  editTarget: OrgTechnicianItem | null;
  onClose: () => void;
  onSaved: (saved: OrgTechnicianItem) => void;
}) {
  return (
    <TechnicianFormDrawerInner
      key={`${props.open ? "open" : "closed"}-${props.editTarget?.id ?? "new"}`}
      {...props}
    />
  );
}

function TechnicianFormDrawerInner({
  organizationId,
  open,
  editTarget,
  onClose,
  onSaved,
}: {
  organizationId: string;
  open: boolean;
  editTarget: OrgTechnicianItem | null;
  onClose: () => void;
  onSaved: (saved: OrgTechnicianItem) => void;
}) {
  const initialExp = String(editTarget?.experienceYears ?? 2);
  const initialStatus: "ACTIVE" | "INACTIVE" =
    editTarget?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
  const initialSnapshot = JSON.stringify({
    provisionedId: null,
    fullName: editTarget?.fullName ?? "",
    selectedSpecialties: editTarget?.specialties ?? [],
    experienceYears: initialExp,
    status: initialStatus,
  });

  const [provisioned, setProvisioned] = React.useState<ProvisionedAccountInfo | null>(null);
  const [fullName, setFullName] = React.useState(editTarget?.fullName ?? "");
  const [selectedSpecialties, setSelectedSpecialties] = React.useState<string[]>(
    editTarget?.specialties ?? []
  );
  const [experienceYears, setExperienceYears] = React.useState(initialExp);
  const [status, setStatus] = React.useState<"ACTIVE" | "INACTIVE">(initialStatus);
  const [techCredPending, setTechCredPending] = React.useState({
    hasUnsavedDrafts: false,
    isUploading: false,
  });

  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
  );
  const specialtyOptions = React.useMemo(
    () =>
      (categoriesQuery.data ?? []).map((cat) => ({
        code: cat.code,
        label: cat.name,
      })),
    [categoriesQuery.data]
  );

  const currentSnapshot = JSON.stringify({
    provisionedId: provisioned?.userId ?? null,
    fullName,
    selectedSpecialties,
    experienceYears,
    status,
  });
  const isDirty =
    open &&
    (currentSnapshot !== initialSnapshot ||
      techCredPending.hasUnsavedDrafts ||
      techCredPending.isUploading);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const years = Math.max(0, Number(experienceYears) || 0);
      if (editTarget) {
        return orgOpsHttpApi.updateTechnician(organizationId, editTarget.id, {
          fullName: fullName.trim(),
          specialties: selectedSpecialties,
          experienceYears: years,
          status,
        });
      }
      return orgOpsHttpApi.createTechnician(organizationId, {
        profileId: provisioned?.userId ?? "",
        fullName: fullName.trim(),
        specialties: selectedSpecialties,
        experienceYears: years,
        status,
      });
    },
    onSuccess: (saved) => {
      onSaved(saved);
      if (techCredPending.hasUnsavedDrafts) {
        toast.info(
          'Đã lưu hồ sơ kỹ thuật viên. Vui lòng nhấn "Gửi duyệt chứng chỉ" hoặc "Cập nhật & gửi duyệt lại" để hoàn tất tải tài liệu.'
        );
        return;
      }
      toast.success(editTarget ? "Đã cập nhật hồ sơ kỹ thuật viên." : "Đã thêm kỹ thuật viên mới.");
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể lưu thông tin kỹ thuật viên.");
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget && !provisioned) {
      toast.error("Vui lòng tạo tài khoản kỹ thuật viên ở Bước 1 trước.");
      return;
    }
    if (!fullName.trim()) {
      toast.error("Vui lòng nhập họ tên kỹ thuật viên.");
      return;
    }
    if (!selectedSpecialties.length) {
      toast.error("Vui lòng chọn ít nhất một chuyên môn.");
      return;
    }
    saveMutation.mutate();
  }

  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title={editTarget ? "Cập nhật kỹ thuật viên" : "Thêm kỹ thuật viên mới"}
      description={
        editTarget
          ? "Điều chỉnh hồ sơ chuyên môn và trạng thái nhận việc của kỹ thuật viên."
          : "Tạo tài khoản xác thực ở Bước 1, sau đó thiết lập hồ sơ kỹ thuật ở Bước 2."
      }
      isDirty={isDirty}
      saving={saveMutation.isPending}
      submitLabel={editTarget ? "Lưu cập nhật" : "Tạo kỹ thuật viên"}
      submitDisabled={(!editTarget && !provisioned) || techCredPending.isUploading}
      formId="tech-step2-form"
      size="lg"
    >
      {!editTarget ? (
        <AccountProvisioningStep
          organizationId={organizationId}
          provisioned={provisioned}
          onProvisioned={(acc) => {
            setProvisioned(acc);
            if (acc) setFullName(acc.fullName);
          }}
        />
      ) : null}

      {!editTarget && !provisioned ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
          Bước 2 (Họ tên, chuyên môn, số năm kinh nghiệm) sẽ mở khóa sau khi hoàn tất tạo tài khoản ở Bước 1.
        </div>
      ) : (
        <form id="tech-step2-form" onSubmit={handleSubmit} className="space-y-4">
          <FormSection
            title={editTarget ? "Thông tin kỹ thuật viên" : "2. Thông tin kỹ thuật viên"}
            description="Chuyên môn và kinh nghiệm phục vụ điều phối lịch hẹn."
          >
            <FormField label="Họ và tên" htmlFor="tech-name" required>
              <Input
                id="tech-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Chuyên môn" htmlFor="tech-spec" required>
              <Combobox<(typeof specialtyOptions)[number]>
                items={specialtyOptions.filter(({ code }) => !selectedSpecialties.includes(code))}
                itemToStringLabel={(option) => option.label}
                value={null}
                onValueChange={(option) => {
                  if (option) setSelectedSpecialties((current) => [...current, option.code]);
                }}
              >
                <ComboboxInput id="tech-spec" placeholder="Tìm và chọn chuyên môn" />
                <ComboboxContent>
                  <ComboboxEmpty>Không tìm thấy chuyên môn</ComboboxEmpty>
                  <ComboboxList>
                    {(option: (typeof specialtyOptions)[number]) => (
                      <ComboboxItem key={option.code} value={option}>
                        {option.label}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedSpecialties.map((code) => {
                  const label = getServiceCategoryLabel(code, categoryLookup);
                  const isInactiveOrUnknown =
                    !categoriesQuery.isPending &&
                    code.trim().toUpperCase() !== "ALL" &&
                    !categoryLookup.has(code.trim().toUpperCase());
                  return (
                    <button
                      key={code}
                      type="button"
                      className="rounded-md border px-2 py-1 text-sm hover:bg-muted"
                      aria-label={`Bỏ ${label}`}
                      onClick={() =>
                        setSelectedSpecialties((current) => current.filter((item) => item !== code))
                      }
                    >
                      {label}
                      {isInactiveOrUnknown ? " (tạm ngưng)" : ""} ×
                    </button>
                  );
                })}
              </div>
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Số năm kinh nghiệm" htmlFor="tech-exp" required>
                <Input
                  id="tech-exp"
                  type="number"
                  min={0}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Trạng thái nhận việc" htmlFor="tech-status">
                <NativeSelect
                  id="tech-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                >
                  <NativeSelectOption value="ACTIVE">Đang hoạt động (ACTIVE)</NativeSelectOption>
                  <NativeSelectOption value="INACTIVE">Tạm ngưng (INACTIVE)</NativeSelectOption>
                </NativeSelect>
              </FormField>
            </div>
          </FormSection>
        </form>
      )}
      {editTarget ? (
        <div className="mt-4 border-t border-border pt-4">
          <OrgQualificationsPanel
            organizationId={organizationId}
            technicianId={editTarget.id}
            embedded
            onPendingStateChange={setTechCredPending}
          />
        </div>
      ) : null}
    </FormDrawer>
  );
}
