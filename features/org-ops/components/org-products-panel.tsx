"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Boxes,
  Check,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  DeviceEligibility,
  OrgProductItem,
  WarrantyStartTrigger,
} from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import {
  cancelMediaUpload,
  parseUploadedMediaRefs,
} from "@/shared/api/media-upload";
import { FileUploader } from "@/shared/ui/file-uploader";
import { Button } from "@/shared/ui/button";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import {
  FormDrawer,
  FormField,
  FormSection,
  focusFirstInvalidField,
} from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";
import { formatVnd } from "@/shared/lib/utils";

const PRODUCT_CATEGORY_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  shortLabel: string;
}> = [
  { value: "AC", label: "Điều hòa (AC)", shortLabel: "Điều hòa" },
  { value: "WASHER", label: "Máy giặt (WASHER)", shortLabel: "Máy giặt" },
  { value: "WATER_PURIFIER", label: "Máy lọc nước (WATER_PURIFIER)", shortLabel: "Máy lọc nước" },
  { value: "FRIDGE", label: "Tủ lạnh (FRIDGE)", shortLabel: "Tủ lạnh" },
  { value: "ELECTRICAL", label: "Điện gia dụng (ELECTRICAL)", shortLabel: "Điện gia dụng" },
  { value: "OTHER", label: "Linh kiện / Khác (OTHER)", shortLabel: "Linh kiện / Khác" },
];

const PRODUCT_CATEGORY_SHORT_LABELS: Record<string, string> = Object.fromEntries(
  PRODUCT_CATEGORY_OPTIONS.map((o) => [o.value, o.shortLabel])
);

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  SMALL_PART: "Linh kiện nhỏ",
  MAJOR_PART: "Linh kiện chính",
  SUPPLY: "Vật tư tiêu hao",
  TOOL: "Dụng cụ",
  LARGE_APPLIANCE: "Thiết bị lớn",
};

const PRODUCT_TYPE_SHORT_LABELS: Record<string, string> = {
  SMALL_PART: "Linh kiện nhỏ",
  MAJOR_PART: "Linh kiện chính",
  SUPPLY: "Vật tư tiêu hao",
  TOOL: "Dụng cụ",
  LARGE_APPLIANCE: "Thiết bị lớn",
};

const DEVICE_ELIGIBILITY_LABELS: Record<DeviceEligibility, string> = {
  NONE: "Không tạo Device (linh kiện / vật tư)",
  OPTIONAL: "Tự tạo Device khi giao hàng (OPTIONAL)",
  REQUIRED: "Bắt buộc tạo Device khi giao hàng (REQUIRED)",
};

const DEVICE_ELIGIBILITY_SHORT_LABELS: Record<string, string> = {
  NONE: "",
  OPTIONAL: "Tự tạo thiết bị",
  REQUIRED: "Bắt buộc tạo thiết bị",
};

function getProductClassificationMeta(p: OrgProductItem) {
  const categoryLabel = PRODUCT_CATEGORY_SHORT_LABELS[p.category] ?? p.category;
  const typeLabel = p.productType
    ? (PRODUCT_TYPE_SHORT_LABELS[p.productType] ?? p.productType)
    : "";
  const deviceLabel = p.deviceEligibility
    ? (DEVICE_ELIGIBILITY_SHORT_LABELS[p.deviceEligibility] ?? "")
    : "";
  const lifecycleNote = [deviceLabel, p.installable ? "Có lắp đặt" : ""]
    .filter(Boolean)
    .join(" · ");
  return { categoryLabel, typeLabel, lifecycleNote };
}

const WARRANTY_TRIGGER_LABELS: Record<WarrantyStartTrigger, string> = {
  DELIVERY_DATE: "Từ ngày giao hàng (DELIVERY_DATE)",
  INSTALLATION_COMPLETED: "Sau khi hoàn tất lắp đặt (INSTALLATION_COMPLETED)",
  CUSTOMER_ACTIVATION: "Chờ kích hoạt (CUSTOMER_ACTIVATION — chỉ tương thích cũ)",
};

const SUPPORTED_WARRANTY_TRIGGERS: WarrantyStartTrigger[] = [
  "DELIVERY_DATE",
  "INSTALLATION_COMPLETED",
];

interface ProductFormValues {
  sku: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  productType: string;
  deviceEligibility: DeviceEligibility;
  warrantyStartTrigger: WarrantyStartTrigger;
  installable: boolean;
  defaultInstallCategory: string;
  unitPrice: string;
  warrantyMonths: string;
  returnWindowDays: string;
  imageUrl: string;
  imageMediaId: string;
  description: string;
  status: "ACTIVE" | "INACTIVE";
}

const DEFAULT_FORM: ProductFormValues = {
  sku: "",
  name: "",
  category: "AC",
  brand: "",
  model: "",
  productType: "SMALL_PART",
  deviceEligibility: "NONE",
  warrantyStartTrigger: "DELIVERY_DATE",
  installable: false,
  defaultInstallCategory: "",
  unitPrice: "100000",
  warrantyMonths: "6",
  returnWindowDays: "7",
  imageUrl: "",
  imageMediaId: "",
  description: "",
  status: "ACTIVE",
};

function normalizeDeviceEligibility(val?: string | null): DeviceEligibility {
  if (val === "OPTIONAL" || val === "REQUIRED") return val;
  return "NONE";
}

function normalizeWarrantyTrigger(val?: string | null): WarrantyStartTrigger {
  if (val === "INSTALLATION_COMPLETED" || val === "CUSTOMER_ACTIVATION") {
    return val;
  }
  return "DELIVERY_DATE";
}

function toFormValues(p: OrgProductItem): ProductFormValues {
  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    brand: p.brand ?? "",
    model: p.model ?? "",
    productType: p.productType || "SMALL_PART",
    deviceEligibility: normalizeDeviceEligibility(p.deviceEligibility),
    warrantyStartTrigger: normalizeWarrantyTrigger(p.warrantyStartTrigger),
    installable: Boolean(p.installable),
    defaultInstallCategory: p.defaultInstallCategory ?? "",
    unitPrice: String(p.unitPrice),
    warrantyMonths: String(p.warrantyMonths ?? 0),
    returnWindowDays: String(p.returnWindowDays ?? 7),
    imageUrl: p.imageUrl ?? "",
    imageMediaId: p.imageMediaId ?? "",
    description: p.description ?? "",
    status: p.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  };
}

export function buildProductPatchPayload(
  form: ProductFormValues,
  initial: ProductFormValues
) {
  const patch: Parameters<typeof orgOpsHttpApi.updateProduct>[2] = {};
  if (form.sku.trim() !== initial.sku.trim()) patch.sku = form.sku.trim();
  if (form.name.trim() !== initial.name.trim()) patch.name = form.name.trim();
  if (form.category.trim() !== initial.category.trim()) {
    patch.category = form.category.trim();
  }
  if (form.brand.trim() !== initial.brand.trim() && form.brand.trim()) {
    patch.brand = form.brand.trim();
  }
  if (form.productType !== initial.productType) {
    patch.productType = form.productType;
  }
  if (form.unitPrice !== initial.unitPrice) {
    patch.unitPrice = Number(form.unitPrice) || 1000;
  }
  if (form.warrantyMonths !== initial.warrantyMonths) {
    patch.warrantyMonths = Math.max(0, Number(form.warrantyMonths) || 0);
  }
  if (form.returnWindowDays !== initial.returnWindowDays) {
    patch.returnWindowDays = Math.max(0, Number(form.returnWindowDays) || 0);
  }
  if (form.imageUrl.trim() !== initial.imageUrl.trim()) {
    patch.imageUrl = form.imageUrl.trim();
  }
  if (
    form.imageMediaId.trim() !== initial.imageMediaId.trim() &&
    form.imageMediaId.trim()
  ) {
    patch.imageMediaId = form.imageMediaId.trim();
  }
  if (form.description.trim() !== initial.description.trim()) {
    patch.description = form.description.trim();
  }
  if (form.status !== initial.status) {
    patch.status = form.status;
  }
  if (form.model.trim() !== initial.model.trim()) {
    patch.model = form.model.trim();
  }
  if (form.deviceEligibility !== initial.deviceEligibility) {
    patch.deviceEligibility = form.deviceEligibility;
  }
  if (form.warrantyStartTrigger !== initial.warrantyStartTrigger) {
    patch.warrantyStartTrigger = form.warrantyStartTrigger;
  }
  if (form.installable !== initial.installable) {
    patch.installable = form.installable;
  }
  if (form.installable) {
    if (
      form.defaultInstallCategory.trim() !==
      initial.defaultInstallCategory.trim()
    ) {
      patch.defaultInstallCategory = form.defaultInstallCategory.trim();
    }
  } else if (initial.defaultInstallCategory.trim() !== "") {
    patch.defaultInstallCategory = "";
  }
  return patch;
}

export function OrgProductsPanel({
  organizationId,
  initialProducts,
}: {
  organizationId: string;
  initialProducts: OrgProductItem[];
}) {
  const router = useRouter();
  const [products, setProducts] =
    React.useState<OrgProductItem[]>(initialProducts);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<OrgProductItem | null>(
    null
  );
  const [form, setForm] = React.useState<ProductFormValues>(DEFAULT_FORM);
  const [initialForm, setInitialForm] =
    React.useState<ProductFormValues>(DEFAULT_FORM);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const [uploadedImageRef, setUploadedImageRef] = React.useState("");
  const [showExternalImageUrl, setShowExternalImageUrl] = React.useState(false);
  const sessionImageMediaIds = React.useRef(new Set<string>());
  const formRef = React.useRef<HTMLDivElement | null>(null);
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

  // Quick inline stock edit state (Pattern C)
  const [stockEditId, setStockEditId] = React.useState<string | null>(null);
  const [stockQty, setStockQty] = React.useState("0");
  const [savingStockId, setSavingStockId] = React.useState<string | null>(null);

  const isDirty = React.useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialForm),
    [form, initialForm]
  );

  function updateField<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  const cancelSessionUploadedImages = React.useCallback(() => {
    for (const mediaId of sessionImageMediaIds.current) {
      void cancelMediaUpload(mediaId, { scope: "org", organizationId });
    }
    sessionImageMediaIds.current.clear();
  }, [organizationId]);

  const openCreate = React.useCallback(() => {
    setEditTarget(null);
    setForm(DEFAULT_FORM);
    setInitialForm(DEFAULT_FORM);
    setUploadedImageRef("");
    setShowExternalImageUrl(false);
    sessionImageMediaIds.current.clear();
    setErrors({});
    setEditorOpen(true);
  }, []);

  const openEdit = React.useCallback((p: OrgProductItem) => {
    const vals = toFormValues(p);
    setEditTarget(p);
    setForm(vals);
    setInitialForm(vals);
    setUploadedImageRef("");
    setShowExternalImageUrl(Boolean(!vals.imageMediaId && vals.imageUrl));
    sessionImageMediaIds.current.clear();
    setErrors({});
    setEditorOpen(true);
  }, []);

  const closeEditor = React.useCallback(() => {
    if (saving || uploadingImage) return;
    cancelSessionUploadedImages();
    setEditorOpen(false);
  }, [cancelSessionUploadedImages, saving, uploadingImage]);

  function validateForm(): boolean {
    const nextErrors: Record<string, string> = {};
    if (!form.sku.trim()) nextErrors.sku = "Vui lòng nhập mã SKU";
    if (!form.name.trim()) nextErrors.name = "Vui lòng nhập tên sản phẩm";
    if (!form.category.trim()) nextErrors.category = "Vui lòng nhập danh mục";
    if (!form.brand.trim()) nextErrors.brand = "Vui lòng nhập thương hiệu (hoặc OEM / Không rõ)";
    const price = Number(form.unitPrice);
    if (!Number.isFinite(price) || price < 1000) {
      nextErrors.unitPrice = "Đơn giá tối thiểu 1.000 VNĐ";
    }
    const rawImageUrl = form.imageUrl.trim();
    if (rawImageUrl && !form.imageMediaId.trim()) {
      if (!/^https:\/\//i.test(rawImageUrl)) {
        nextErrors.imageUrl = "URL ảnh bên ngoài phải bắt đầu bằng https://";
        setShowExternalImageUrl(true);
      } else if (rawImageUrl.length > 255) {
        nextErrors.imageUrl =
          "URL ảnh bên ngoài tối đa 255 ký tự (khuyên dùng Tải ảnh lên)";
        setShowExternalImageUrl(true);
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalidField(formRef.current);
      return false;
    }
    return true;
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (saving || uploadingImage) return;
    if (!validateForm()) return;
    setSaving(true);
    try {
      if (editTarget) {
        const patch = buildProductPatchPayload(form, initialForm);
        if (Object.keys(patch).length === 0) {
          sessionImageMediaIds.current.clear();
          setEditorOpen(false);
          toast.info("Không có thay đổi mới");
          return;
        }
        const updated = await orgOpsHttpApi.updateProduct(
          organizationId,
          editTarget.id,
          patch
        );
        setProducts((prev) =>
          prev.map((p) => (p.id === editTarget.id ? updated : p))
        );
        toast.success("Đã cập nhật sản phẩm");
      } else {
        const created = await orgOpsHttpApi.createProduct(organizationId, {
          sku: form.sku.trim(),
          name: form.name.trim(),
          category: form.category.trim(),
          brand: form.brand.trim() || undefined,
          productType: form.productType,
          unitPrice: Number(form.unitPrice) || 1000,
          warrantyMonths: Math.max(0, Number(form.warrantyMonths) || 0),
          returnWindowDays: Math.max(0, Number(form.returnWindowDays) || 0),
          imageUrl: form.imageUrl.trim() || undefined,
          imageMediaId: form.imageMediaId.trim() || undefined,
          description: form.description.trim() || undefined,
          status: form.status,
          model: form.model.trim() || undefined,
          deviceEligibility: form.deviceEligibility,
          warrantyStartTrigger: form.warrantyStartTrigger,
          installable: form.installable,
          defaultInstallCategory:
            form.installable && form.defaultInstallCategory.trim()
              ? form.defaultInstallCategory.trim()
              : undefined,
        });
        setProducts((prev) => [created, ...prev]);
        toast.success("Đã thêm sản phẩm mới");
      }
      sessionImageMediaIds.current.clear();
      setEditorOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể lưu sản phẩm"
      );
    } finally {
      setSaving(false);
    }
  }

  const handleInlineStockSave = React.useCallback(
    async (product: OrgProductItem) => {
      setSavingStockId(product.id);
      try {
        const updated = await orgOpsHttpApi.updateInventory(
          organizationId,
          product.id,
          Math.max(0, Number(stockQty) || 0)
        );
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? updated : p))
        );
        toast.success(`Đã cập nhật tồn kho ${product.sku}`);
        setStockEditId(null);
        router.refresh();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể cập nhật tồn kho"
        );
      } finally {
        setSavingStockId(null);
      }
    },
    [organizationId, router, stockQty]
  );

  const handleDelete = React.useCallback(
    async (p: OrgProductItem) => {
      try {
        await orgOpsHttpApi.deleteProduct(organizationId, p.id);
        setProducts((prev) => prev.filter((item) => item.id !== p.id));
        toast.success("Đã xóa sản phẩm");
        router.refresh();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể xóa sản phẩm"
        );
      }
    },
    [organizationId, router]
  );

  const renderStockControl = React.useCallback(
    (p: OrgProductItem) => {
      const isEditingStock = stockEditId === p.id;
      const isSavingStock = savingStockId === p.id;
      if (isEditingStock) {
        return (
          <div className="inline-flex items-center gap-1">
            <Input
              type="number"
              min={0}
              aria-label={`Số lượng tồn kho ${p.name}`}
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleInlineStockSave(p);
                } else if (e.key === "Escape") {
                  setStockEditId(null);
                }
              }}
              className="h-8 w-20 px-2 text-xs tabular-nums"
              autoFocus
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSavingStock}
              onClick={() => void handleInlineStockSave(p)}
              aria-label="Lưu tồn kho"
              className="h-8 px-2"
            >
              <Check className="h-3.5 w-3.5 text-success" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingStock}
              onClick={() => setStockEditId(null)}
              aria-label="Hủy sửa tồn kho"
              className="h-8 px-2"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      }
      return (
        <div className="inline-flex items-center gap-2">
          <span className="tabular-nums font-medium">{p.availableQty}</span>
          {p.reservedQty > 0 ? (
            <span className="text-xs text-muted-foreground">
              (giữ: {p.reservedQty})
            </span>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setStockEditId(p.id);
              setStockQty(String(p.availableQty));
            }}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <Boxes className="h-3.5 w-3.5" />
            Kho
          </Button>
        </div>
      );
    },
    [handleInlineStockSave, savingStockId, stockEditId, stockQty]
  );

  const renderActionsMenu = React.useCallback(
    (p: OrgProductItem) => (
      <RowActionsMenu
        ariaLabel={`Thao tác cho sản phẩm ${p.name}`}
        groups={[
          {
            id: "edit",
            items: [
              {
                id: "edit-product",
                label: "Chỉnh sửa sản phẩm",
                icon: Pencil,
                onSelect: () => openEdit(p),
              },
              {
                id: "edit-stock",
                label: "Cập nhật tồn kho",
                icon: Boxes,
                onSelect: () => {
                  setStockEditId(p.id);
                  setStockQty(String(p.availableQty));
                },
              },
            ],
          },
          {
            id: "danger",
            items: [
              {
                id: "delete-product",
                label: "Xóa sản phẩm",
                icon: Trash2,
                destructive: true,
                onSelect: () => void handleDelete(p),
              },
            ],
          },
        ]}
      />
    ),
    [handleDelete, openEdit]
  );

  const columns = React.useMemo<DataTableColumn<OrgProductItem>[]>(
    () => [
      {
        accessorKey: "sku",
        header: "SKU",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.sku}</span>
        ),
      },
      {
        accessorKey: "name",
        header: "Sản phẩm",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex max-w-xs items-start gap-2.5">
              {p.imageUrl ? (
                <Image
                  src={p.imageUrl}
                  alt={p.name}
                  width={36}
                  height={36}
                  unoptimized
                  className="h-9 w-9 shrink-0 rounded-md border border-border object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  <Package className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.brand ? `${p.brand} · ` : ""}
                  {p.model ? `Model ${p.model} · ` : ""}
                  {p.description || "—"}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: "category",
        header: "Nhóm / Loại",
        cell: ({ row }) => {
          const p = row.original;
          const { categoryLabel, typeLabel, lifecycleNote } = getProductClassificationMeta(p);
          return (
            <div className="space-y-0.5 text-muted-foreground">
              <p className="text-foreground">{categoryLabel}</p>
              {typeLabel ? <p className="text-xs">{typeLabel}</p> : null}
              {lifecycleNote ? <p className="text-xs">{lifecycleNote}</p> : null}
            </div>
          );
        },
      },
      {
        id: "warranty",
        header: "Bảo hành / Đổi trả",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              BH {p.warrantyMonths ?? 0} tháng · Đổi {p.returnWindowDays ?? 0} ngày
            </span>
          );
        },
      },
      {
        accessorKey: "unitPrice",
        header: "Đơn giá",
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-medium tabular-nums">
            {formatVnd(row.original.unitPrice)}
          </span>
        ),
      },
      {
        id: "stock",
        header: "Tồn kho (Sửa nhanh)",
        cell: ({ row }) => renderStockControl(row.original),
      },
      {
        accessorKey: "status",
        header: "Trạng thái",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => (
          <div className="flex justify-end whitespace-nowrap">
            {renderActionsMenu(row.original)}
          </div>
        ),
      },
    ],
    [renderActionsMenu, renderStockControl]
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Kho sản phẩm & linh kiện</h2>
          <p className="text-xs text-muted-foreground">
            Quản lý danh mục sản phẩm và chỉnh sửa nhanh số lượng tồn kho trực
            tiếp trên dòng.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Thêm sản phẩm
        </Button>
      </div>

      {isDesktopTable ? (
        <DataTable
          hideSearch
          serverSide
          data={products}
          columns={columns}
          emptyMessage="Chưa có sản phẩm nào."
        />
      ) : products.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Chưa có sản phẩm nào.
        </p>
      ) : (
        <div className="space-y-3">
          {products.map((p) => {
            const { categoryLabel, typeLabel, lifecycleNote } = getProductClassificationMeta(p);
            const metaLine = [categoryLabel, typeLabel, lifecycleNote]
              .filter(Boolean)
              .join(" · ");

            return (
              <div
                key={p.id}
                className="space-y-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {p.imageUrl ? (
                      <Image
                        src={p.imageUrl}
                        alt={p.name}
                        width={40}
                        height={40}
                        unoptimized
                        className="h-10 w-10 shrink-0 rounded-md border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-mono text-xs text-muted-foreground">
                        {p.sku}
                      </p>
                      <p className="truncate font-medium text-foreground">
                        {p.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {metaLine}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                  <div>
                    <p className="font-medium tabular-nums text-foreground">
                      {formatVnd(p.unitPrice)}
                    </p>
                    <p className="text-muted-foreground">
                      BH {p.warrantyMonths ?? 0} tháng · Đổi{" "}
                      {p.returnWindowDays ?? 0} ngày
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {renderStockControl(p)}
                    {renderActionsMenu(p)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FormDrawer
        open={editorOpen}
        onClose={closeEditor}
        title={
          editTarget
            ? `Chỉnh sửa sản phẩm: ${editTarget.name}`
            : "Thêm sản phẩm & linh kiện mới"
        }
        description={
          editTarget
            ? `SKU: ${editTarget.sku}`
            : "Điền thông tin danh mục, vòng đời thiết bị và chính sách hậu mãi."
        }
        isDirty={isDirty || uploadedImageRef !== ""}
        saving={saving}
        submitDisabled={uploadingImage}
        submitLabel={
          uploadingImage
            ? "Đang tải ảnh..."
            : editTarget
              ? "Lưu cập nhật"
              : "Tạo sản phẩm"
        }
        onSubmit={handleSaveProduct}
        size="xl"
      >
        <div ref={formRef} className="space-y-5">
              <FormSection
                title="Thông tin cơ bản & Phân loại"
                description="Định danh SKU, nhóm danh mục và phân loại vật tư thương mại."
              >
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <FormField
                    label="Mã SKU"
                    htmlFor="prod-sku"
                    required
                    error={errors.sku}
                  >
                    <Input
                      id="prod-sku"
                      value={form.sku}
                      onChange={(e) => updateField("sku", e.target.value)}
                      placeholder="VD: CAP-DAIKIN-35UF"
                      required
                    />
                  </FormField>
                  <FormField
                    label="Tên sản phẩm"
                    htmlFor="prod-name"
                    required
                    error={errors.name}
                  >
                    <Input
                      id="prod-name"
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="VD: Tụ điều hòa Daikin 35uF"
                      required
                    />
                  </FormField>
                  <FormField
                    label="Danh mục"
                    htmlFor="prod-cat"
                    required
                    error={errors.category}
                  >
                    <NativeSelect
                      id="prod-cat"
                      value={form.category}
                      onChange={(e) => updateField("category", e.target.value)}
                      required
                    >
                      {form.category &&
                      !PRODUCT_CATEGORY_OPTIONS.some(
                        (opt) => opt.value === form.category
                      ) ? (
                        <NativeSelectOption value={form.category}>
                          {form.category}
                        </NativeSelectOption>
                      ) : null}
                      {PRODUCT_CATEGORY_OPTIONS.map((opt) => (
                        <NativeSelectOption key={opt.value} value={opt.value}>
                          {opt.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label="Thương hiệu"
                    htmlFor="prod-brand"
                    required
                    error={errors.brand}
                  >
                    <Input
                      id="prod-brand"
                      value={form.brand}
                      onChange={(e) => updateField("brand", e.target.value)}
                      placeholder="VD: Daikin, Panasonic, OEM..."
                      required
                    />
                  </FormField>
                  <FormField label="Model / Đời máy" htmlFor="prod-model">
                    <Input
                      id="prod-model"
                      value={form.model}
                      maxLength={255}
                      onChange={(e) => updateField("model", e.target.value)}
                      placeholder="VD: FTKY25WMVMV"
                    />
                  </FormField>
                  <FormField label="Loại sản phẩm" htmlFor="prod-type">
                    <NativeSelect
                      id="prod-type"
                      value={form.productType}
                      onChange={(e) =>
                        updateField("productType", e.target.value)
                      }
                    >
                      {Object.entries(PRODUCT_TYPE_LABELS).map(
                        ([val, label]) => (
                          <NativeSelectOption key={val} value={val}>
                            {label}
                          </NativeSelectOption>
                        )
                      )}
                    </NativeSelect>
                  </FormField>
                  <FormField label="Trạng thái kinh doanh" htmlFor="prod-status">
                    <NativeSelect
                      id="prod-status"
                      value={form.status}
                      onChange={(e) =>
                        updateField(
                          "status",
                          e.target.value as "ACTIVE" | "INACTIVE"
                        )
                      }
                    >
                      <NativeSelectOption value="ACTIVE">Đang kinh doanh (ACTIVE)</NativeSelectOption>
                      <NativeSelectOption value="INACTIVE">Tạm ngưng (INACTIVE)</NativeSelectOption>
                    </NativeSelect>
                  </FormField>
                </div>
              </FormSection>

              <FormSection
                title="Quản lý vòng đời thiết bị & Lắp đặt"
                description="Cấu hình độc lập giữa loại sản phẩm thương mại và quy tắc tự tạo Device hoặc dịch vụ lắp đặt sau giao hàng."
              >
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <FormField
                    label="Quản lý dưới dạng Device"
                    htmlFor="prod-device-eligibility"
                    hint="Chọn NONE cho vật tư/linh kiện; OPTIONAL/REQUIRED tự tạo Device cho từng đơn vị giao thành công."
                  >
                    <NativeSelect
                      id="prod-device-eligibility"
                      value={form.deviceEligibility}
                      onChange={(e) =>
                        updateField(
                          "deviceEligibility",
                          normalizeDeviceEligibility(e.target.value)
                        )
                      }
                    >
                      {Object.entries(DEVICE_ELIGIBILITY_LABELS).map(
                        ([val, label]) => (
                          <NativeSelectOption key={val} value={val}>
                            {label}
                          </NativeSelectOption>
                        )
                      )}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label="Danh mục dịch vụ lắp đặt mặc định"
                    htmlFor="prod-install-category"
                    hint="Chỉ áp dụng khi sản phẩm hỗ trợ đặt kèm dịch vụ lắp đặt."
                  >
                    <Input
                      id="prod-install-category"
                      value={form.defaultInstallCategory}
                      maxLength={255}
                      disabled={!form.installable}
                      onChange={(e) =>
                        updateField("defaultInstallCategory", e.target.value)
                      }
                      placeholder="VD: AC_INSTALLATION"
                    />
                  </FormField>
                </div>
                <label
                  htmlFor="prod-installable"
                  className="mt-3 flex min-h-10 cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
                >
                  <input
                    id="prod-installable"
                    type="checkbox"
                    checked={form.installable}
                    onChange={(e) =>
                      updateField("installable", e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                  />
                  <span className="leading-snug">
                    <span className="font-medium text-foreground">
                      Sản phẩm hỗ trợ dịch vụ lắp đặt kèm theo
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Cho phép khách hàng chọn gói lắp đặt đủ điều kiện khi thanh toán.
                    </span>
                  </span>
                </label>
              </FormSection>

              <FormSection
                title="Định giá & Chính sách hậu mãi"
                description="Giá bán niêm yết cùng thời hạn bảo hành, thời điểm kích hoạt và đổi trả áp dụng cho đơn hàng."
              >
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <FormField
                    label="Đơn giá (VNĐ)"
                    htmlFor="prod-price"
                    required
                    error={errors.unitPrice}
                  >
                    <Input
                      id="prod-price"
                      type="number"
                      min={1000}
                      value={form.unitPrice}
                      onChange={(e) => updateField("unitPrice", e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField
                    label="Bảo hành (tháng)"
                    htmlFor="prod-warranty"
                  >
                    <Input
                      id="prod-warranty"
                      type="number"
                      min={0}
                      value={form.warrantyMonths}
                      onChange={(e) =>
                        updateField("warrantyMonths", e.target.value)
                      }
                    />
                  </FormField>
                  <FormField
                    label="Thời điểm bắt đầu bảo hành"
                    htmlFor="prod-warranty-trigger"
                    hint={
                      initialForm.warrantyStartTrigger === "CUSTOMER_ACTIVATION"
                        ? "Sản phẩm đang giữ cấu hình cũ; khuyến nghị chuyển sang Từ ngày giao hàng hoặc Sau khi hoàn tất lắp đặt."
                        : "Chọn thời điểm tính bảo hành phù hợp với quy trình giao nhận hoặc lắp đặt."
                    }
                  >
                    <NativeSelect
                      id="prod-warranty-trigger"
                      value={form.warrantyStartTrigger}
                      onChange={(e) =>
                        updateField(
                          "warrantyStartTrigger",
                          normalizeWarrantyTrigger(e.target.value)
                        )
                      }
                    >
                      {(initialForm.warrantyStartTrigger === "CUSTOMER_ACTIVATION"
                        ? ([...SUPPORTED_WARRANTY_TRIGGERS, "CUSTOMER_ACTIVATION"] as WarrantyStartTrigger[])
                        : SUPPORTED_WARRANTY_TRIGGERS
                      ).map((val) => (
                        <NativeSelectOption key={val} value={val}>
                          {WARRANTY_TRIGGER_LABELS[val]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label="Đổi trả (ngày)"
                    htmlFor="prod-return-days"
                  >
                    <Input
                      id="prod-return-days"
                      type="number"
                      min={0}
                      value={form.returnWindowDays}
                      onChange={(e) =>
                        updateField("returnWindowDays", e.target.value)
                      }
                    />
                  </FormField>
                </div>
              </FormSection>

              <FormSection
                title="Mô tả & Thông số kỹ thuật"
                description="Thông tin chi tiết về model tương thích và quy cách kỹ thuật."
                collapsible
                defaultOpen
              >
                <FormField label="Mô tả chi tiết" htmlFor="prod-description">
                  <Textarea
                    id="prod-description"
                    rows={4}
                    value={form.description}
                    onChange={(e) => updateField("description", e.target.value)}
                    placeholder="Thông số kỹ thuật, model tương thích, lưu ý lắp đặt..."
                  />
                </FormField>
              </FormSection>

              <FormSection
                title="Hình ảnh sản phẩm"
                description="Tải ảnh sản phẩm trực tiếp qua thư viện HomeCare để bảo đảm đường dẫn ổn định và kiểm duyệt định dạng."
              >
                <FileUploader
                  value={uploadedImageRef}
                  purpose="PUBLIC_IMAGE"
                  organizationId={organizationId}
                  scope="org"
                  documentType="CATALOG_PRODUCT_IMAGE"
                  multiple={false}
                  maxFiles={1}
                  accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                  allowedMimeTypes={[
                    "image/jpeg",
                    "image/png",
                    "image/webp",
                    "image/gif",
                  ]}
                  formatLabel="JPG, PNG, WEBP, GIF · Tối đa 10MB"
                  inputLabel="Chọn ảnh sản phẩm"
                  buttonLabel="Tải ảnh sản phẩm"
                  showFileList={false}
                  onUploadingChange={setUploadingImage}
                  disabled={saving}
                  onChange={(next) => {
                    setUploadedImageRef(next);
                    const refs = parseUploadedMediaRefs(next);
                    const uploaded = refs[0];
                    if (uploaded?.mediaId) {
                      sessionImageMediaIds.current.add(uploaded.mediaId);
                      setShowExternalImageUrl(false);
                      setErrors((prev) => {
                        const rest = { ...prev };
                        delete rest.imageUrl;
                        return rest;
                      });
                      setForm((prev) => ({
                        ...prev,
                        imageMediaId: uploaded.mediaId ?? "",
                        imageUrl: uploaded.publicUrl || prev.imageUrl,
                      }));
                    } else {
                      updateField("imageMediaId", "");
                    }
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto px-0 text-xs"
                    aria-expanded={showExternalImageUrl}
                    onClick={() => setShowExternalImageUrl((v) => !v)}
                  >
                    {showExternalImageUrl
                      ? "Ẩn nhập URL ảnh thủ công"
                      : "Hoặc dùng URL ảnh HTTPS bên ngoài (tối đa 255 ký tự)"}
                  </Button>
                  {form.imageUrl.trim() ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto px-2 py-1 text-xs text-muted-foreground"
                      onClick={() => {
                        setUploadedImageRef("");
                        setForm((prev) => ({
                          ...prev,
                          imageMediaId: "",
                          imageUrl: "",
                        }));
                      }}
                    >
                      Xóa ảnh hiện tại
                    </Button>
                  ) : null}
                </div>
                {showExternalImageUrl ? (
                  <FormField
                    label="URL hình ảnh bên ngoài"
                    htmlFor="prod-image-url"
                    error={errors.imageUrl}
                    hint="Chỉ dùng cho link HTTPS công khai (≤ 255 ký tự). Nên ưu tiên tải ảnh trực tiếp để tránh gãy link bên thứ ba."
                  >
                    <Input
                      id="prod-image-url"
                      type="url"
                      maxLength={255}
                      placeholder="https://..."
                      value={form.imageUrl}
                      onChange={(e) => {
                        const nextUrl = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          imageUrl: nextUrl,
                          imageMediaId: nextUrl !== prev.imageUrl ? "" : prev.imageMediaId,
                        }));
                        if (errors.imageUrl) {
                          setErrors((prev) => {
                            const next = { ...prev };
                            delete next.imageUrl;
                            return next;
                          });
                        }
                      }}
                    />
                  </FormField>
                ) : null}
                <div className="flex h-44 w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-card">
                  {form.imageUrl.trim() ? (
                    <Image
                      src={form.imageUrl}
                      alt={form.name || "Xem trước ảnh sản phẩm"}
                      width={176}
                      height={176}
                      unoptimized
                      className="h-full w-full object-contain p-2"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
                      <Package className="h-7 w-7 opacity-60" />
                      <span>Chưa có ảnh sản phẩm</span>
                    </div>
                  )}
                </div>
              </FormSection>

              {editTarget ? (
                <FormSection
                  title="Tồn kho hiện tại"
                  description="Bạn có thể sửa nhanh số lượng tồn ngay trên bảng danh sách."
                >
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-md border border-border bg-card p-3">
                      <span className="text-xs text-muted-foreground">
                        Khả dụng
                      </span>
                      <p className="mt-0.5 text-base font-semibold tabular-nums">
                        {editTarget.availableQty}
                      </p>
                    </div>
                    <div className="rounded-md border border-border bg-card p-3">
                      <span className="text-xs text-muted-foreground">
                        Đang giữ chỗ
                      </span>
                      <p className="mt-0.5 text-base font-semibold tabular-nums">
                        {editTarget.reservedQty}
                      </p>
                    </div>
                  </div>
                </FormSection>
              ) : null}
        </div>
      </FormDrawer>
    </div>
  );
}
