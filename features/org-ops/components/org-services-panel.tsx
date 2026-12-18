"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueries, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { Award, CheckCircle2, Clock, Pencil, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import type {
  OfferingCompatibilityMode,
  OfferingDeviceCompatibilitySpec,
  OrgServiceCoverageArea,
  OrgServiceItem,
} from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { OrgServiceCompatibilitySection } from "./org-service-compatibility-section";
import {
  buildAttributesPayload,
  OrgServiceDynamicFields,
} from "./org-service-dynamic-fields";
import { OrgQualificationsPanel } from "./org-qualifications-panel";
import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import {
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
} from "@/shared/api/media-upload";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { SearchableCombobox } from "@/shared/ui/combobox";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FileUploader } from "@/shared/ui/file-uploader";
import {
  FormDrawer,
  FormField,
  FormSection,
} from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";
import { formatVnd } from "@/shared/lib/utils";

import { getServiceCategoryLabel } from "../lib/service-labels";
import {
  buildCategoryLookup,
  CREDENTIAL_STATUS_META,
  resolveCategoryMeta,
  resolveServiceCategoryName,
  useActiveServiceCategories,
  useCategoryFields,
  type CategoryEligibilityItem,
  type ServiceCategoryItem,
} from "@/shared/api/service-categories";

function getCategoryEligibilityBadge(el?: CategoryEligibilityItem): {
  label: string;
  variant: "success" | "destructive" | "warning" | "secondary";
} {
  if (!el) {
    return { label: "Chưa có hồ sơ", variant: "secondary" };
  }
  if (el.eligible) {
    return { label: "Đã xác minh", variant: "success" };
  }
  if (el.requirements.some((r) => r.effectiveStatus === "EXPIRED")) {
    return { label: "Hết hạn", variant: "destructive" };
  }
  if (el.requirements.some((r) => r.effectiveStatus === "PENDING")) {
    return { label: "Chờ duyệt", variant: "secondary" };
  }
  if (
    el.requirements.some(
      (r) => r.effectiveStatus === "REJECTED" || r.effectiveStatus === "REVOKED"
    )
  ) {
    return { label: "Cần nộp lại", variant: "destructive" };
  }
  return { label: "Chưa nộp", variant: "warning" };
}

const coverageAreaDraftSchema = z.object({
  locationCode: z.string(),
  level: z.enum(["PROVINCE", "WARD"]),
  name: z.string().optional(),
});

function createServiceFormSchema(
  categoryLookup: ReadonlyMap<string, ServiceCategoryItem>,
  eligibilityByCategory: ReadonlyMap<string, CategoryEligibilityItem>,
  existingEditCategory?: string | null
) {
  return z
    .object({
      name: z.string().trim().min(1, "Vui lòng nhập tên dịch vụ"),
      category: z.string().trim().min(1, "Vui lòng chọn danh mục"),
      basePrice: z.string(),
      priceType: z.enum(["FIXED", "QUOTE_REQUIRED"]),
      inspectionFee: z.string(),
      inspectionFeePolicy: z.enum(["NO_FEE", "CREDIT_FULL", "NON_CREDITABLE"]),
      workmanshipDurationDays: z.string(),
      coverageAreas: z.array(coverageAreaDraftSchema),
      duration: z.string().refine((val) => {
        const n = Number(val);
        return Number.isFinite(n) && n >= 15;
      }, "Thời lượng tối thiểu 15 phút"),
      description: z.string(),
      shortDescription: z.string().max(300, "Mô tả ngắn tối đa 300 ký tự"),
      includedWork: z.string().max(4000, "Phạm vi bao gồm tối đa 4000 ký tự"),
      excludedWork: z.string().max(4000, "Phạm vi không bao gồm tối đa 4000 ký tự"),
      preparationNotes: z.string().max(2000, "Lưu ý chuẩn bị tối đa 2000 ký tự"),
      active: z.boolean(),
    })
    .superRefine((data, ctx) => {
      const basePrice = Number(data.basePrice);
      if (!Number.isSafeInteger(basePrice) || basePrice < 0 ||
        (data.priceType === "FIXED" && !data.basePrice.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["basePrice"],
          message: "Vui lòng nhập giá hợp lệ, theo đơn vị VNĐ.",
        });
      }
      const fee = Number(data.inspectionFee);
      if (data.inspectionFeePolicy !== "NO_FEE" && (!Number.isSafeInteger(fee) || fee <= 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["inspectionFee"],
          message: "Vui lòng nhập phí khảo sát lớn hơn 0 VNĐ.",
        });
      }
      const catMeta = resolveCategoryMeta(data.category, categoryLookup);
      const keepingExistingCategory =
        Boolean(existingEditCategory) &&
        data.category.trim().toUpperCase() === existingEditCategory!.trim().toUpperCase();
      if (!catMeta && categoryLookup.size > 0 && !keepingExistingCategory) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["category"],
          message: "Vui lòng chọn danh mục dịch vụ hợp lệ",
        });
      } else {
        const wDaysRaw = data.workmanshipDurationDays.trim();
        const wDays = wDaysRaw === "" ? Number.NaN : Number(wDaysRaw);
        const minDays = catMeta?.minWorkmanshipDays ?? 0;
        const maxDays = catMeta?.maxWorkmanshipDays ?? 3650;
        if (!Number.isInteger(wDays) || wDays < minDays || wDays > maxDays) {
          const catLabel = catMeta?.name ?? resolveServiceCategoryName(data.category, categoryLookup);
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["workmanshipDurationDays"],
            message: `Bảo hành tay nghề cho ${catLabel} phải từ ${minDays} đến ${maxDays} ngày`,
          });
        }
      }
      if (data.active && data.coverageAreas.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["coverageAreas"],
          message:
            "Cần ít nhất 1 khu vực phục vụ (Tỉnh/Thành hoặc Phường/Xã) trước khi bật Đang hoạt động.",
        });
      }
      if (data.active && !data.shortDescription.trim() && !data.description.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shortDescription"],
          message:
            "Cần nhập mô tả ngắn hoặc mô tả chi tiết trước khi bật Đang hoạt động.",
        });
      }
      const elig = eligibilityByCategory.get(data.category.trim().toUpperCase());
      if (data.active && elig && !elig.eligible) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["active"],
          message:
            "Chưa đáp ứng đủ hồ sơ chứng chỉ hợp lệ để kích hoạt. Hãy lưu dưới dạng Tạm ngưng (Nháp) hoặc hoàn tất hồ sơ.",
        });
      }
    });
}

type ServiceFormValues = {
  name: string;
  category: string;
  basePrice: string;
  priceType: "FIXED" | "QUOTE_REQUIRED";
  inspectionFee: string;
  inspectionFeePolicy: "NO_FEE" | "CREDIT_FULL" | "NON_CREDITABLE";
  workmanshipDurationDays: string;
  coverageAreas: CoverageDraftItem[];
  duration: string;
  description: string;
  shortDescription: string;
  includedWork: string;
  excludedWork: string;
  preparationNotes: string;
  active: boolean;
};
type CoverageDraftItem = z.infer<typeof coverageAreaDraftSchema>;

interface LocationOption {
  officialCode: string;
  name: string;
}

const locationHeaders = gatewayHeaders({ personal: true });

const DEFAULT_SERVICE_FORM: ServiceFormValues = {
  name: "",
  category: "",
  basePrice: "",
  priceType: "FIXED",
  inspectionFee: "",
  inspectionFeePolicy: "NO_FEE",
  workmanshipDurationDays: "14",
  coverageAreas: [],
  duration: "60",
  description: "",
  shortDescription: "",
  includedWork: "",
  excludedWork: "",
  preparationNotes: "",
  active: false,
};

function toServicePublicationLabel(s: OrgServiceItem): {
  status: string;
  label?: string;
} {
  if (s.publicationStatus === "DRAFT" && !s.active) {
    return { status: "DRAFT", label: "Bản nháp" };
  }
  return { status: s.active ? "ACTIVE" : "INACTIVE" };
}

function serializeOfferingThumbnail(s: OrgServiceItem | null): string {
  if (!s || (!s.thumbnailMediaId && !s.thumbnailUrl)) return "";
  return serializeUploadedMediaRefs([
    {
      mediaId: s.thumbnailMediaId ?? undefined,
      documentType: "PUBLIC_IMAGE",
      fileName: s.name,
      objectKey: s.thumbnailUrl ?? s.id,
      bucket: "public-catalog",
      publicUrl: s.thumbnailUrl ?? undefined,
    },
  ]);
}

function serializeOfferingGallery(s: OrgServiceItem | null): string {
  if (!s?.galleryMedia?.length) return "";
  return serializeUploadedMediaRefs(
    s.galleryMedia.map((g, idx) => ({
      mediaId: g.mediaId,
      documentType: "PUBLIC_IMAGE",
      fileName: `gallery-${idx + 1}`,
      objectKey: g.url ?? g.mediaId,
      bucket: "public-catalog",
      publicUrl: g.url ?? undefined,
    }))
  );
}

export function OrgServicesPanel({
  organizationId,
  initialServices,
  initialOpenCapabilities = false,
}: {
  organizationId: string;
  initialServices: OrgServiceItem[];
  initialOpenCapabilities?: boolean;
}) {
  const router = useRouter();
  const [services, setServices] =
    React.useState<OrgServiceItem[]>(initialServices);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [capabilitiesOpen, setCapabilitiesOpen] = React.useState(initialOpenCapabilities);
  const [isDesktopTable, setIsDesktopTable] = React.useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopTable(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const [editTarget, setEditTarget] = React.useState<OrgServiceItem | null>(
    null
  );
  const [initialCoverageAreas, setInitialCoverageAreas] = React.useState<
    CoverageDraftItem[]
  >([]);
  const [coverageLevelDraft, setCoverageLevelDraft] = React.useState<
    "PROVINCE" | "WARD"
  >("PROVINCE");
  const [coverageProvinceDraft, setCoverageProvinceDraft] = React.useState("");
  const [coverageWardDraft, setCoverageWardDraft] = React.useState("");
  const [thumbnailValue, setThumbnailValue] = React.useState("");
  const [galleryValue, setGalleryValue] = React.useState("");
  const [mediaUploading, setMediaUploading] = React.useState(false);
  const [attributesState, setAttributesState] = React.useState<Record<string, unknown>>({});
  const [compatibilityMode, setCompatibilityMode] =
    React.useState<OfferingCompatibilityMode>("NOT_APPLICABLE");
  const [compatibilitySpec, setCompatibilitySpec] =
    React.useState<OfferingDeviceCompatibilitySpec>({
      supportedDeviceTypes: [],
      supportedBrands: [],
      attributeRules: [],
    });

  const categoriesQuery = useActiveServiceCategories();
  const activeCategories = React.useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data]
  );
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(activeCategories),
    [activeCategories]
  );
  const eligibilityQuery = useQuery({
    queryKey: ["org", organizationId, "eligibility"],
    queryFn: () => orgOpsHttpApi.listCurrentEligibility(organizationId),
  });
  const eligibilityByCategory = React.useMemo(() => {
    const map = new Map<string, CategoryEligibilityItem>();
    for (const el of eligibilityQuery.data ?? []) {
      map.set(el.categoryCode.trim().toUpperCase(), el);
    }
    return map;
  }, [eligibilityQuery.data]);
  const serviceFormSchema = React.useMemo(
    () =>
      createServiceFormSchema(
        categoryLookup,
        eligibilityByCategory,
        editTarget?.category
      ),
    [categoryLookup, eligibilityByCategory, editTarget?.category]
  );

  const form = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: DEFAULT_SERVICE_FORM,
  });

  const watchedValues = useWatch({ control: form.control });
  const watchedCoverageAreas = useWatch({
    control: form.control,
    name: "coverageAreas",
  });
  const currentCategory = watchedValues.category ?? DEFAULT_SERVICE_FORM.category;
  const categoryFieldsQuery = useCategoryFields(drawerOpen ? currentCategory : null);
  const categoryFields = React.useMemo(
    () => categoryFieldsQuery.data ?? [],
    [categoryFieldsQuery.data]
  );
  const currentCoverageAreas =
    watchedCoverageAreas ?? DEFAULT_SERVICE_FORM.coverageAreas;
  const currentActive = watchedValues.active ?? false;
  const currentPriceType = watchedValues.priceType ?? "FIXED";
  const currentInspectionPolicy = watchedValues.inspectionFeePolicy ?? "NO_FEE";
  const selectedCategoryMeta = resolveCategoryMeta(currentCategory, categoryLookup);
  const selectedEligibility = eligibilityByCategory.get(
    currentCategory.trim().toUpperCase()
  );
  const isEditingInactiveCategory =
    Boolean(editTarget) &&
    !categoriesQuery.isPending &&
    activeCategories.length > 0 &&
    !categoryLookup.has(currentCategory.trim().toUpperCase());
  const errors = form.formState.errors;

  const provinces = useQuery({
    queryKey: ["locations", "provinces"],
    queryFn: ({ signal }) => requestGateway<LocationOption[]>({
      url: "/locations/provinces", headers: locationHeaders, signal,
    }),
    enabled: drawerOpen,
  });
  const wards = useQuery({
    queryKey: ["locations", "wards", coverageProvinceDraft],
    queryFn: ({ signal }) => requestGateway<LocationOption[]>({
      url: `/locations/${encodeURIComponent(coverageProvinceDraft)}/wards`,
      headers: locationHeaders,
      signal,
    }),
    enabled: drawerOpen && coverageLevelDraft === "WARD" && Boolean(coverageProvinceDraft),
  });
  const savedWardQueries = useQueries({
    queries: initialCoverageAreas.filter((area) => area.level === "WARD").map(({ locationCode }) => ({
      queryKey: ["locations", "detail", locationCode],
      queryFn: ({ signal }: { signal: AbortSignal }) => requestGateway<LocationOption>({
        url: `/locations/${encodeURIComponent(locationCode)}`, headers: locationHeaders, signal,
      }),
      enabled: drawerOpen,
      retry: false,
    })),
  });
  const selectedLocation = coverageLevelDraft === "PROVINCE"
    ? provinces.data?.find((province) => province.officialCode === coverageProvinceDraft)
    : wards.data?.find((ward) => ward.officialCode === coverageWardDraft);
  const provinceOptions = React.useMemo(
    () =>
      (provinces.data ?? []).map(({ officialCode, name }) => ({
        value: officialCode,
        label: name,
      })),
    [provinces.data]
  );
  const wardOptions = React.useMemo(
    () =>
      (wards.data ?? []).map(({ officialCode, name }) => ({
        value: officialCode,
        label: name,
      })),
    [wards.data]
  );

  const saveMutation = useMutation({
    mutationFn: async ({
      values,
      target,
      prevAreas,
    }: {
      values: ServiceFormValues;
      target: OrgServiceItem | null;
      prevAreas: CoverageDraftItem[];
    }) => {
      const fee = values.inspectionFeePolicy === "NO_FEE" ? 0 : Number(values.inspectionFee);
      const areasPayload: OrgServiceCoverageArea[] = values.coverageAreas.map(
        (a) => ({
          locationCode: a.locationCode,
          level: a.level,
          active: true,
        })
      );
      const attributesPayload = buildAttributesPayload(categoryFields, attributesState);
      const thumbRef = parseUploadedMediaRefs(thumbnailValue)[0];
      const galleryIds = parseUploadedMediaRefs(galleryValue)
        .map((r) => r.mediaId)
        .filter((id): id is string => Boolean(id));
      const basePayload = {
        name: values.name.trim(),
        category: values.category.trim(),
        description: values.description.trim() || undefined,
        ...(values.shortDescription.trim()
          ? { shortDescription: values.shortDescription.trim() }
          : {}),
        ...(values.includedWork.trim()
          ? { includedWork: values.includedWork.trim() }
          : {}),
        ...(values.excludedWork.trim()
          ? { excludedWork: values.excludedWork.trim() }
          : {}),
        ...(values.preparationNotes.trim()
          ? { preparationNotes: values.preparationNotes.trim() }
          : {}),
        ...(thumbRef?.mediaId ? { thumbnailMediaId: thumbRef.mediaId } : {}),
        ...(target && target.thumbnailMediaId && !thumbRef?.mediaId
          ? { clearThumbnail: true }
          : {}),
        ...(galleryValue ? { galleryMediaIds: galleryIds } : target?.galleryMedia?.length ? { galleryMediaIds: [] } : {}),
        basePrice: Number(values.basePrice),
        priceType: values.priceType,
        inspectionFee: fee,
        inspectionFeePolicy: values.inspectionFeePolicy,
        workmanshipDurationDays: Number(values.workmanshipDurationDays),
        estimatedDurationMinutes: Math.max(15, Number(values.duration) || 60),
        attributes: attributesPayload,
        compatibilityMode,
        deviceCompatibility: compatibilitySpec,
      };
      if (fee > 500000) {
        toast.warning(
          "Phí khảo sát vượt ngưỡng cảnh báo mềm (500.000 VNĐ) và sẽ được gắn cờ hậu kiểm Admin."
        );
      }
      if (target) {
        let savedAreas = target.coverageAreas ?? [];
        const coverageChanged =
          prevAreas.length !== areasPayload.length ||
          prevAreas.some((previous) => !areasPayload.some((area) =>
            area.locationCode === previous.locationCode && area.level === previous.level
          ));
        // The API rejects empty coverage while the offering is still active.
        const clearAfterDeactivation = coverageChanged && target.active && areasPayload.length === 0;
        if (coverageChanged && !clearAfterDeactivation) {
          savedAreas = await orgOpsHttpApi.replaceServiceCoverage(
            organizationId,
            target.id,
            areasPayload
          );
        }
        const updated = await orgOpsHttpApi.updateService(
          organizationId,
          target.id,
          { ...basePayload, active: values.active }
        );
        if (clearAfterDeactivation) {
          savedAreas = await orgOpsHttpApi.replaceServiceCoverage(organizationId, target.id, areasPayload);
        }
        return {
          mode: "update" as const,
          item: {
            ...updated,
            coverageAreas: savedAreas,
            status: updated.active ? ("ACTIVE" as const) : ("INACTIVE" as const),
          },
        };
      }
      let saved = await orgOpsHttpApi.createService(organizationId, {
        ...basePayload,
        active: false,
      });
      let savedAreas: OrgServiceCoverageArea[] = [];
      try {
        if (areasPayload.length > 0) {
          savedAreas = await orgOpsHttpApi.replaceServiceCoverage(
            organizationId,
            saved.id,
            areasPayload
          );
        }
        if (values.active) {
          saved = await orgOpsHttpApi.updateService(organizationId, saved.id, {
            ...basePayload,
            active: true,
          });
        }
      } catch (err) {
        // Persist the created draft in local state so retries PATCH this offering instead of re-POSTing claimed media (409).
        const draftItem: OrgServiceItem = {
          ...saved,
          coverageAreas: savedAreas,
          status: saved.active ? "ACTIVE" : "INACTIVE",
        };
        setServices((prev) =>
          prev.some((s) => s.id === draftItem.id)
            ? prev.map((s) => (s.id === draftItem.id ? draftItem : s))
            : [draftItem, ...prev]
        );
        setEditTarget(draftItem);
        const mappedSavedAreas: CoverageDraftItem[] = savedAreas
          .filter((c) => c.active !== false && c.locationCode?.trim())
          .map((c) => ({
            locationCode: c.locationCode.trim(),
            level: c.level === "WARD" ? "WARD" : "PROVINCE",
          }));
        setInitialCoverageAreas(mappedSavedAreas);
        setThumbnailValue(serializeOfferingThumbnail(draftItem));
        setGalleryValue(serializeOfferingGallery(draftItem));
        throw err;
      }
      return {
        mode: "create" as const,
        item: {
          ...saved,
          coverageAreas: savedAreas,
          status: saved.active ? ("ACTIVE" as const) : ("INACTIVE" as const),
        },
      };
    },
    onSuccess: (result) => {
      if (result.mode === "update") {
        setServices((prev) =>
          prev.map((s) => (s.id === result.item.id ? result.item : s))
        );
        toast.success("Đã cập nhật dịch vụ");
      } else {
        setServices((prev) => [result.item, ...prev]);
        toast.success("Đã tạo dịch vụ mới");
      }
      setDrawerOpen(false);
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể lưu dịch vụ");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (s: OrgServiceItem) =>
      orgOpsHttpApi.deleteService(organizationId, s.id),
    onSuccess: (_res, s) => {
      setServices((prev) => prev.filter((item) => item.id !== s.id));
      toast.success("Đã xóa dịch vụ");
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể xóa dịch vụ");
    },
  });

  function handleCategoryChange(nextCategory: string) {
    const nextMeta = resolveCategoryMeta(nextCategory, categoryLookup);
    form.setValue("category", nextCategory, {
      shouldDirty: true,
      shouldValidate: false,
    });
    if (nextMeta) {
      const parsed = Number(form.getValues("workmanshipDurationDays"));
      let nextDays = form.getValues("workmanshipDurationDays");
      if (!Number.isFinite(parsed) || parsed < nextMeta.minWorkmanshipDays) {
        nextDays = String(nextMeta.minWorkmanshipDays);
      } else if (parsed > nextMeta.maxWorkmanshipDays) {
        nextDays = String(nextMeta.maxWorkmanshipDays);
      }
      form.setValue("workmanshipDurationDays", nextDays, {
        shouldDirty: true,
        shouldValidate: false,
      });
    }
    form.clearErrors(["category", "workmanshipDurationDays"]);
    setAttributesState({});
    setCompatibilityMode("NOT_APPLICABLE");
    setCompatibilitySpec({
      supportedDeviceTypes: [],
      supportedBrands: [],
      attributeRules: [],
    });
  }

  function handleAddCoverageArea() {
    if (!selectedLocation) return;
    const { officialCode: locationCode, name } = selectedLocation;
    const existing = form.getValues("coverageAreas");
    const exists = existing.some(
      (a) =>
        a.level === coverageLevelDraft &&
        a.locationCode.toLowerCase() === locationCode.toLowerCase()
    );
    if (exists) {
      toast.error("Khu vực phục vụ này đã có trong danh sách.");
      return;
    }
    form.setValue(
      "coverageAreas",
      [...existing, { locationCode, level: coverageLevelDraft, name }],
      { shouldDirty: true, shouldValidate: true }
    );
    if (coverageLevelDraft === "PROVINCE") setCoverageProvinceDraft("");
    setCoverageWardDraft("");
  }

  function handleRemoveCoverageArea(target: CoverageDraftItem) {
    const existing = form.getValues("coverageAreas");
    form.setValue(
      "coverageAreas",
      existing.filter(
        (a) =>
          !(
            a.level === target.level &&
            a.locationCode === target.locationCode
          )
      ),
      { shouldDirty: true, shouldValidate: true }
    );
  }

  const openCreate = React.useCallback(() => {
    setEditTarget(null);
    setInitialCoverageAreas([]);
    const firstCat = activeCategories[0];
    form.reset({
      ...DEFAULT_SERVICE_FORM,
      category: firstCat?.code ?? DEFAULT_SERVICE_FORM.category,
      workmanshipDurationDays: firstCat
        ? String(firstCat.defaultWorkmanshipDays)
        : DEFAULT_SERVICE_FORM.workmanshipDurationDays,
    });
    setCoverageLevelDraft("PROVINCE");
    setCoverageProvinceDraft("");
    setCoverageWardDraft("");
    setThumbnailValue("");
    setGalleryValue("");
    setAttributesState({});
    setCompatibilityMode("NOT_APPLICABLE");
    setCompatibilitySpec({
      supportedDeviceTypes: [],
      supportedBrands: [],
      attributeRules: [],
    });
    setDrawerOpen(true);
  }, [activeCategories, form]);

  const openEdit = React.useCallback(
    (s: OrgServiceItem) => {
      const mappedAreas: CoverageDraftItem[] = (s.coverageAreas ?? [])
        .filter((c) => c.active !== false && c.locationCode?.trim())
        .map((c) => ({
          locationCode: c.locationCode.trim(),
          level: c.level === "WARD" ? "WARD" : "PROVINCE",
        }));
      const vals: ServiceFormValues = {
        name: s.name,
        category: s.category,
        basePrice: s.priceType === "QUOTE_REQUIRED" && s.basePrice === 0 ? "" : String(s.basePrice),
        priceType: s.priceType ?? "FIXED",
        inspectionFee: s.inspectionFeePolicy && s.inspectionFeePolicy !== "NO_FEE"
          ? String(s.inspectionFee ?? "")
          : "",
        inspectionFeePolicy: s.inspectionFeePolicy ?? "NO_FEE",
        workmanshipDurationDays: String(s.workmanshipDurationDays ?? 14),
        coverageAreas: mappedAreas,
        duration: String(s.estimatedDurationMinutes),
        description: s.description ?? "",
        shortDescription: s.shortDescription ?? "",
        includedWork: s.includedWork ?? "",
        excludedWork: s.excludedWork ?? "",
        preparationNotes: s.preparationNotes ?? "",
        active: s.active,
      };
      setEditTarget(s);
      setInitialCoverageAreas(mappedAreas);
      form.reset(vals);
      setCoverageLevelDraft("PROVINCE");
      setCoverageProvinceDraft("");
      setCoverageWardDraft("");
      setThumbnailValue(serializeOfferingThumbnail(s));
      setGalleryValue(serializeOfferingGallery(s));
      setAttributesState(s.attributes ? { ...s.attributes } : {});
      setCompatibilityMode(s.compatibilityMode ?? "NOT_APPLICABLE");
      setCompatibilitySpec(
        s.deviceCompatibility ?? {
          supportedDeviceTypes: [],
          supportedBrands: [],
          attributeRules: [],
        }
      );
      setDrawerOpen(true);
    },
    [form]
  );

  const columns = React.useMemo<DataTableColumn<OrgServiceItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Tên dịch vụ",
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="max-w-xs">
              <p className="font-medium truncate">{s.name}</p>
              {s.description ? (
                <p
                  className="truncate text-xs text-muted-foreground"
                  title={s.description}
                >
                  {s.description}
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: "category",
        header: "Danh mục",
        cell: ({ row }) => {
          const s = row.original;
          const catMeta = resolveCategoryMeta(s.category, categoryLookup);
          return (
            <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
              <span>{getServiceCategoryLabel(s.category, categoryLookup)}</span>
              {catMeta?.requiresQualification ? (
                <>
                  <Badge variant="outline" className="text-xs font-normal">
                    Cần chứng chỉ
                  </Badge>
                  {eligibilityQuery.data ? (
                    (() => {
                      const info = getCategoryEligibilityBadge(
                        eligibilityByCategory.get(s.category.trim().toUpperCase())
                      );
                      return (
                        <Badge variant={info.variant} className="text-xs font-normal">
                          {info.label}
                        </Badge>
                      );
                    })()
                  ) : null}
                </>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "coverage",
        header: "Phạm vi phục vụ",
        cell: ({ row }) => {
          const count = (row.original.coverageAreas ?? []).filter(
            (c) => c.active !== false
          ).length;
          return (
            <span className="text-xs text-muted-foreground">
              {count > 0 ? `${count} khu vực` : "Chưa cấu hình"}
            </span>
          );
        },
      },
      {
        accessorKey: "estimatedDurationMinutes",
        header: "Thời lượng dự kiến",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {row.original.estimatedDurationMinutes
              ? `${row.original.estimatedDurationMinutes} phút`
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "basePrice",
        header: "Giá dịch vụ",
        cell: ({ row }) => (
          <span>
            {row.original.priceType === "QUOTE_REQUIRED"
              ? "Cần báo giá"
              : row.original.basePrice ? formatVnd(row.original.basePrice) : "Liên hệ"}
          </span>
        ),
      },
      {
        accessorKey: "active",
        header: "Trạng thái",
        cell: ({ row }) => {
          const badge = toServicePublicationLabel(row.original);
          return badge.label ? (
            <Badge variant="secondary">{badge.label}</Badge>
          ) : (
            <StatusBadge status={badge.status} />
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="text-right">
              <RowActionsMenu
                ariaLabel={`Thao tác cho dịch vụ ${s.name}`}
                groups={[
                  {
                    id: "edit",
                    items: [
                      {
                        id: "edit-service",
                        label: "Chỉnh sửa dịch vụ",
                        icon: Pencil,
                        onSelect: () => openEdit(s),
                      },
                    ],
                  },
                  {
                    id: "danger",
                    items: [
                      {
                        id: "delete-service",
                        label: "Xóa dịch vụ",
                        icon: Trash2,
                        destructive: true,
                        onSelect: () => deleteMutation.mutate(s),
                      },
                    ],
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [categoryLookup, deleteMutation, eligibilityByCategory, eligibilityQuery.data, openEdit]
  );

  const highRiskCategories = React.useMemo(
    () => activeCategories.filter((c) => c.requiresQualification),
    [activeCategories]
  );

  return (
    <div className="min-w-0 space-y-4">
      <section
        aria-label="Năng lực chuyên môn"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5"
      >
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-semibold text-foreground">
            Chứng chỉ năng lực bắt buộc (nhóm dịch vụ rủi ro cao)
          </p>
          <div className="flex flex-wrap gap-2">
            {highRiskCategories.map((cat) => {
              const info = getCategoryEligibilityBadge(
                eligibilityByCategory.get(cat.code.trim().toUpperCase())
              );
              return (
                <Badge
                  key={cat.code}
                  variant={info.variant}
                  className="gap-1.5"
                >
                  <span>{cat.name}:</span>
                  <span className="font-semibold">{info.label}</span>
                </Badge>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setDrawerOpen(false);
              setCapabilitiesOpen(true);
            }}
          >
            <Award className="h-4 w-4" />
            Chứng chỉ năng lực
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setCapabilitiesOpen(false);
              openCreate();
            }}
          >
            <Plus className="h-4 w-4" />
            Thêm dịch vụ
          </Button>
        </div>
      </section>

      {isDesktopTable ? (
        <DataTable
          hideSearch
          serverSide
          data={services}
          columns={columns}
          emptyMessage="Chưa có dịch vụ nào."
        />
      ) : services.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Chưa có dịch vụ nào.
        </p>
      ) : (
        <div className="space-y-3">
          {services.map((s) => {
            const catMeta = resolveCategoryMeta(s.category, categoryLookup);
            const info = getCategoryEligibilityBadge(
              eligibilityByCategory.get(s.category.trim().toUpperCase())
            );
            const covCount = (s.coverageAreas ?? []).filter((c) => c.active !== false).length;
            return (
              <div key={s.id} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-foreground">{s.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {getServiceCategoryLabel(s.category, categoryLookup)} ·{" "}
                      {covCount > 0 ? `${covCount} khu vực` : "Chưa cấu hình"}
                    </p>
                  </div>
                  <StatusBadge status={toServicePublicationLabel(s).status} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {s.priceType === "QUOTE_REQUIRED"
                      ? "Cần báo giá"
                      : s.basePrice
                        ? formatVnd(s.basePrice)
                        : "Liên hệ"}
                  </span>
                  {catMeta?.requiresQualification ? (
                    <Badge variant={info.variant}>
                      {info.label === "Đã xác minh" ? "Đủ chứng chỉ" : info.label}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex justify-end gap-2 pt-1 border-t border-border">
                  <Button type="button" size="sm" variant="outline" onClick={() => openEdit(s)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Sửa
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => deleteMutation.mutate(s)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FormDrawer
        open={capabilitiesOpen}
        onClose={() => setCapabilitiesOpen(false)}
        title="Chứng chỉ năng lực theo danh mục"
        description="Tải lên chứng chỉ để mở khóa kích hoạt các dịch vụ thuộc nhóm rủi ro cao."
        size="xl"
      >
        <OrgQualificationsPanel organizationId={organizationId} embedded />
      </FormDrawer>

      <FormDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editTarget ? "Cập nhật dịch vụ" : "Thêm dịch vụ mới"}
        description="Thiết lập thông tin danh mục, thời lượng và đơn giá niêm yết của dịch vụ."
        isDirty={form.formState.isDirty || thumbnailValue !== serializeOfferingThumbnail(editTarget) || galleryValue !== serializeOfferingGallery(editTarget)}
        saving={saveMutation.isPending}
        submitDisabled={mediaUploading}
        submitLabel={editTarget ? "Lưu cập nhật" : "Tạo dịch vụ"}
        onSubmit={form.handleSubmit((values) => {
          if (
            values.active &&
            selectedEligibility &&
            !selectedEligibility.eligible
          ) {
            form.setError("active", {
              type: "manual",
              message:
                "Chưa đáp ứng đủ hồ sơ chứng chỉ hợp lệ để kích hoạt. Hãy lưu dưới dạng Tạm ngưng (Nháp) hoặc hoàn tất hồ sơ.",
            });
            return;
          }
          saveMutation.mutate({
            values,
            target: editTarget,
            prevAreas: initialCoverageAreas,
          });
        })}
        size="lg"
      >
        <FormSection
          title="Thông tin dịch vụ"
          description="Tên hiển thị trên danh mục đặt lịch và nhóm chuyên môn."
        >
          <FormField
            label="Tên dịch vụ"
            htmlFor="svc-name"
            required
            error={errors.name?.message}
          >
            <Input
              id="svc-name"
              placeholder="VD: Bảo dưỡng & vệ sinh điều hòa treo tường"
              {...form.register("name")}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Danh mục"
              htmlFor="svc-cat"
              required
              error={errors.category?.message}
            >
              <NativeSelect
                id="svc-cat"
                value={currentCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                required
              >
                {!currentCategory ? (
                  <NativeSelectOption value="" disabled>
                    -- Chọn danh mục --
                  </NativeSelectOption>
                ) : null}
                {editTarget &&
                !categoriesQuery.isPending &&
                activeCategories.length > 0 &&
                !activeCategories.some(
                  (c) => c.code.toUpperCase() === editTarget.category.trim().toUpperCase()
                ) ? (
                  <NativeSelectOption value={editTarget.category}>
                    {resolveServiceCategoryName(editTarget.category, categoryLookup)} (Tạm ngưng)
                  </NativeSelectOption>
                ) : null}
                {activeCategories.map((cat) => (
                  <NativeSelectOption key={cat.code} value={cat.code}>
                    {cat.requiresQualification
                      ? `${cat.name} (Cần chứng chỉ)`
                      : cat.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {categoriesQuery.isError ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-destructive">
                  <span>Không thể tải danh mục dịch vụ.</span>
                  <button
                    type="button"
                    className="font-medium underline underline-offset-2"
                    onClick={() => void categoriesQuery.refetch()}
                  >
                    Thử lại
                  </button>
                </div>
              ) : null}
            </FormField>
            <FormField
              label="Trạng thái hiển thị"
              htmlFor="svc-active"
              hint={
                currentActive
                  ? undefined
                  : 'Chọn "Đang hoạt động" để mở bán dịch vụ sau khi lưu.'
              }
            >
              <NativeSelect
                id="svc-active"
                value={currentActive ? "ACTIVE" : "INACTIVE"}
                onChange={(e) =>
                  form.setValue("active", e.target.value === "ACTIVE", {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                <NativeSelectOption value="ACTIVE">Đang hoạt động</NativeSelectOption>
                <NativeSelectOption value="INACTIVE">
                  {!editTarget || editTarget.publicationStatus === "DRAFT"
                    ? "Bản nháp (chưa mở bán)"
                    : "Tạm ngưng"}
                </NativeSelectOption>
              </NativeSelect>
            </FormField>
          </div>
          {isEditingInactiveCategory ? (
            <Alert variant="destructive">
              <AlertDescription>
                Danh mục{" "}
                <strong>{resolveServiceCategoryName(currentCategory, categoryLookup)}</strong>{" "}
                hiện đang tạm ngưng. Bạn chỉ có thể cập nhật thông tin gói hiện có hoặc chuyển sang danh mục đang hoạt động khác.
              </AlertDescription>
            </Alert>
          ) : null}
          {selectedCategoryMeta?.requiresQualification ? (
            <div
              className="space-y-2.5 rounded-lg border border-border bg-surface-secondary/40 p-3"
              aria-label="Checklist điều kiện kích hoạt dịch vụ"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Điều kiện chứng chỉ danh mục {selectedCategoryMeta.name}
                  {typeof selectedEligibility?.policyVersion === "number"
                    ? ` (chính sách v${selectedEligibility.policyVersion})`
                    : ""}
                </span>
                <Badge variant={selectedEligibility?.eligible ? "success" : "warning"}>
                  {selectedEligibility?.eligible ? "Đủ điều kiện kích hoạt" : "Chưa đủ điều kiện"}
                </Badge>
              </div>
              {selectedEligibility?.requirements.length ? (
                <ul className="space-y-1.5 text-xs">
                  {selectedEligibility.requirements.map((req) => (
                    <li
                      key={req.requirementId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/60 bg-card px-2.5 py-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.effectiveStatus === "VERIFIED" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : req.effectiveStatus === "PENDING" ? (
                          <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                        )}
                        <span className="font-medium text-foreground">
                          {req.credentialTypeName}
                        </span>
                        <Badge variant="outline" className="text-xs font-normal">
                          {req.targetScope === "TECHNICIAN" ? "Kỹ thuật viên" : "Doanh nghiệp"}
                        </Badge>
                      </div>
                      <span className="text-muted-foreground">
                        {req.statusReason || CREDENTIAL_STATUS_META[req.effectiveStatus].label}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Danh mục này yêu cầu chứng chỉ xác minh trước khi kích hoạt.
                </p>
              )}
              {!selectedEligibility?.eligible ? (
                <p className="text-xs text-muted-foreground">
                  Bạn vẫn có thể lưu dịch vụ ở trạng thái <strong>Tạm ngưng</strong> và bổ sung hồ sơ tại{" "}
                  <Link
                    href="/org/services?tab=qualifications#qualifications"
                    className="font-medium underline underline-offset-2 hover:text-primary"
                  >
                    Cài đặt tổ chức → Chứng chỉ chuyên môn
                  </Link>
                  {selectedEligibility?.requirements.some((r) => r.targetScope === "TECHNICIAN" && !r.satisfied) ? (
                    <>
                      {" "}hoặc{" "}
                      <Link
                        href="/org/workforce"
                        className="font-medium underline underline-offset-2 hover:text-primary"
                      >
                        Quản lý đội ngũ kỹ thuật viên
                      </Link>
                    </>
                  ) : null}
                  .
                </p>
              ) : null}
              {errors.active?.message ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.active.message}
                </p>
              ) : null}
            </div>
          ) : null}
          <FormField
            label="Mô tả ngắn"
            htmlFor="svc-short-desc"
            hint="Tối đa 300 ký tự, hiển thị ở thẻ dịch vụ."
            error={errors.shortDescription?.message}
          >
            <Input
              id="svc-short-desc"
              maxLength={300}
              placeholder="VD: Vệ sinh dàn lạnh, dàn nóng & kiểm tra áp suất gas"
              {...form.register("shortDescription")}
            />
          </FormField>
          <FormField
            label="Mô tả quy trình"
            htmlFor="svc-desc"
            hint="Các hạng mục công việc bao gồm trong gói dịch vụ."
          >
            <Textarea
              id="svc-desc"
              rows={3}
              placeholder="Mô tả chi tiết phạm vi kiểm tra, vệ sinh, vật tư đi kèm..."
              {...form.register("description")}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Hạng mục bao gồm"
              htmlFor="svc-included"
              error={errors.includedWork?.message}
            >
              <Textarea
                id="svc-included"
                rows={2}
                placeholder="VD: Kiểm tra block, xịt rửa lưới lọc, đo dòng điện..."
                {...form.register("includedWork")}
              />
            </FormField>
            <FormField
              label="Hạng mục không bao gồm"
              htmlFor="svc-excluded"
              error={errors.excludedWork?.message}
            >
              <Textarea
                id="svc-excluded"
                rows={2}
                placeholder="VD: Không bao gồm nạp gas bổ sung hoặc thay tụ đề..."
                {...form.register("excludedWork")}
              />
            </FormField>
          </div>
          <FormField
            label="Lưu ý khách hàng cần chuẩn bị"
            htmlFor="svc-prep"
            error={errors.preparationNotes?.message}
          >
            <Input
              id="svc-prep"
              maxLength={2000}
              placeholder="VD: Dọn trống khu vực dưới điều hòa, chuẩn bị nguồn điện"
              {...form.register("preparationNotes")}
            />
          </FormField>
        </FormSection>

        <FormSection
          title="Hình ảnh dịch vụ"
          description="Ảnh đại diện và bộ sưu tập tối đa 6 ảnh công khai (JPG, PNG, WEBP)."
        >
          <FormField label="Ảnh đại diện gói dịch vụ" htmlFor="svc-thumbnail-upload">
            <FileUploader
              value={thumbnailValue}
              onChange={setThumbnailValue}
              purpose="PUBLIC_IMAGE"
              scope="organization"
              organizationId={organizationId}
              documentType="PUBLIC_IMAGE"
              multiple={false}
              maxFiles={1}
              maxSizeMb={5}
              accept="image/jpeg,image/png,image/webp"
              allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
              formatLabel="JPG, PNG, WEBP · Tối đa 5MB"
              buttonLabel="Tải ảnh đại diện"
              disabled={saveMutation.isPending}
              onUploadingChange={setMediaUploading}
            />
          </FormField>
          <FormField label="Thư viện ảnh dịch vụ (tối đa 6 ảnh)" htmlFor="svc-gallery-upload">
            <FileUploader
              value={galleryValue}
              onChange={setGalleryValue}
              purpose="PUBLIC_IMAGE"
              scope="organization"
              organizationId={organizationId}
              documentType="PUBLIC_IMAGE"
              multiple
              maxFiles={6}
              maxSizeMb={5}
              accept="image/jpeg,image/png,image/webp"
              allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
              formatLabel="JPG, PNG, WEBP · Tối đa 6 ảnh, 5MB/ảnh"
              buttonLabel="Thêm ảnh thư viện"
              disabled={saveMutation.isPending}
              onUploadingChange={setMediaUploading}
            />
          </FormField>
        </FormSection>

        <FormSection
          title="Định giá & Bảo hành tay nghề"
          description="Cơ sở báo giá, phí khảo sát, thời gian bảo hành và phân bổ khung lịch."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Hình thức báo giá" htmlFor="svc-price-type">
              <NativeSelect
                id="svc-price-type"
                value={currentPriceType}
                onChange={(e) =>
                  form.setValue(
                    "priceType",
                    e.target.value as ServiceFormValues["priceType"],
                    { shouldDirty: true }
                  )
                }
              >
                <NativeSelectOption value="FIXED">Giá niêm yết cố định</NativeSelectOption>
                <NativeSelectOption value="QUOTE_REQUIRED">Khảo sát & báo giá</NativeSelectOption>
              </NativeSelect>
            </FormField>
            <FormField
              label={currentPriceType === "FIXED" ? "Giá niêm yết (VNĐ)" : "Giá tham khảo (VNĐ)"}
              htmlFor="svc-price"
              required={currentPriceType === "FIXED"}
              hint={currentPriceType === "QUOTE_REQUIRED" ? "Có thể để trống. Giá chính thức được báo sau khảo sát." : undefined}
              error={errors.basePrice?.message}
            >
              <Input
                id="svc-price"
                type="number"
                min={0}
                {...form.register("basePrice")}
              />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Chính sách phí khảo sát"
              htmlFor="svc-inspection-policy"
            >
              <NativeSelect
                id="svc-inspection-policy"
                value={currentInspectionPolicy}
                onChange={(e) => {
                  const policy = e.target.value as ServiceFormValues["inspectionFeePolicy"];
                  form.setValue("inspectionFeePolicy", policy, { shouldDirty: true });
                  if (policy === "NO_FEE") {
                    form.setValue("inspectionFee", "", { shouldDirty: true });
                    form.clearErrors("inspectionFee");
                  }
                }}
              >
                <NativeSelectOption value="NO_FEE">Miễn phí khảo sát</NativeSelectOption>
                <NativeSelectOption value="CREDIT_FULL">Khấu trừ 100% vào hóa đơn</NativeSelectOption>
                <NativeSelectOption value="NON_CREDITABLE">Không khấu trừ</NativeSelectOption>
              </NativeSelect>
            </FormField>
            {currentInspectionPolicy !== "NO_FEE" ? (
              <FormField
                label="Phí khảo sát (VNĐ)"
                htmlFor="svc-inspection-fee"
                required
                error={errors.inspectionFee?.message}
              >
                <Input
                  id="svc-inspection-fee"
                  type="number"
                  min={1}
                  {...form.register("inspectionFee")}
                />
              </FormField>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Bảo hành tay nghề (ngày)"
              htmlFor="svc-warranty"
              required
              hint={
                selectedCategoryMeta
                  ? `Trong khoảng ${selectedCategoryMeta.minWorkmanshipDays} – ${selectedCategoryMeta.maxWorkmanshipDays} ngày`
                  : undefined
              }
              error={errors.workmanshipDurationDays?.message}
            >
              <Input
                id="svc-warranty"
                type="number"
                min={selectedCategoryMeta?.minWorkmanshipDays ?? 0}
                max={selectedCategoryMeta?.maxWorkmanshipDays ?? 3650}
                {...form.register("workmanshipDurationDays")}
              />
            </FormField>
            <FormField
              label="Thời lượng (phút)"
              htmlFor="svc-dur"
              required
              error={errors.duration?.message}
            >
              <Input
                id="svc-dur"
                type="number"
                min={15}
                {...form.register("duration")}
              />
            </FormField>
          </div>
        </FormSection>
        <OrgServiceDynamicFields
          fields={categoryFields}
          loading={categoryFieldsQuery.isPending}
          values={attributesState}
          onChange={setAttributesState}
        />
        <OrgServiceCompatibilitySection
          mode={compatibilityMode}
          spec={compatibilitySpec}
          categoryFields={categoryFields}
          onChangeMode={setCompatibilityMode}
          onChangeSpec={setCompatibilitySpec}
        />
        <FormSection
          title="Khu vực phục vụ"
          description="Thêm ít nhất một khu vực để kích hoạt dịch vụ."
          className="@container"
        >
          <div className="grid gap-3 @[24rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <FormField label="Cấp khu vực phục vụ" htmlFor="svc-coverage-level" className="min-w-0">
              <NativeSelect
                id="svc-coverage-level"
                value={coverageLevelDraft}
                onChange={(e) => {
                  setCoverageLevelDraft(e.target.value === "WARD" ? "WARD" : "PROVINCE");
                  setCoverageProvinceDraft("");
                  setCoverageWardDraft("");
                }}
              >
                <NativeSelectOption value="PROVINCE">Tỉnh / Thành phố</NativeSelectOption>
                <NativeSelectOption value="WARD">Phường / Xã</NativeSelectOption>
              </NativeSelect>
            </FormField>
            <FormField label="Tỉnh / Thành phố" htmlFor="svc-coverage-province" className="min-w-0">
              <SearchableCombobox
                id="svc-coverage-province"
                options={provinceOptions}
                value={coverageProvinceDraft}
                disabled={!provinces.data?.length}
                onValueChange={(nextValue) => {
                  setCoverageProvinceDraft(nextValue);
                  setCoverageWardDraft("");
                }}
                placeholder={
                  provinces.isError
                    ? "Không tải được danh sách"
                    : provinces.isPending
                      ? "Đang tải…"
                      : provinces.data?.length
                        ? "Tìm và chọn tỉnh / thành phố"
                        : "Không có tỉnh / thành phố"
                }
                emptyText="Không tìm thấy tỉnh / thành phố."
              />
            </FormField>
          </div>
          {coverageLevelDraft === "WARD" ? (
            <FormField label="Phường / Xã" htmlFor="svc-coverage-ward">
              <SearchableCombobox
                id="svc-coverage-ward"
                options={wardOptions}
                value={coverageWardDraft}
                disabled={!coverageProvinceDraft || !wards.data?.length}
                onValueChange={setCoverageWardDraft}
                placeholder={
                  !coverageProvinceDraft
                    ? "Chọn tỉnh / thành phố trước"
                    : wards.isError
                      ? "Không tải được danh sách"
                      : wards.isPending
                        ? "Đang tải…"
                        : wards.data?.length
                          ? "Tìm và chọn phường / xã"
                          : "Không có phường / xã"
                }
                emptyText="Không tìm thấy phường / xã."
              />
            </FormField>
          ) : null}
          {provinces.isError || wards.isError ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void (provinces.isError ? provinces.refetch() : wards.refetch())}
            >
              Tải lại danh sách khu vực
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" disabled={!selectedLocation} onClick={handleAddCoverageArea}>
            <Plus className="h-3.5 w-3.5" />
            Thêm khu vực
          </Button>
          {errors.coverageAreas?.message ? (
            <p role="alert" className="text-xs text-destructive">{errors.coverageAreas.message}</p>
          ) : null}

          {currentCoverageAreas.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {currentCoverageAreas.map((area) => {
                const locations = area.level === "PROVINCE" ? provinces.data : savedWardQueries.map((query) => query.data);
                const name = area.name ?? locations?.find((location) => location?.officialCode === area.locationCode)?.name ?? area.locationCode;
                return (
                  <Badge
                    key={`${area.level}:${area.locationCode}`}
                    variant="secondary"
                    className="max-w-full gap-1.5 py-1 pr-1.5 whitespace-normal"
                  >
                    <span className="min-w-0 wrap-anywhere">{name}</span>
                    <button
                      type="button"
                      aria-label={`Xóa khu vực ${name}`}
                      onClick={() => handleRemoveCoverageArea(area)}
                      className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Chưa có khu vực phục vụ nào được chọn.
            </p>
          )}
        </FormSection>
      </FormDrawer>
    </div>
  );
}
