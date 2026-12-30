"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Filter, MapPin, RotateCcw, SlidersHorizontal, Star } from "lucide-react";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import type {
  PublicLocationOption,
  ServiceCategoryItem,
} from "@/features/storefront/api/storefront.server";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

function ResponsiveFilterShell({
  title,
  activeCount,
  resetHref,
  children,
}: {
  title: string;
  activeCount: number;
  resetHref: string;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <>
      {/* Mobile / Tablet compact trigger bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 lg:hidden">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setMobileOpen(true)}
          className="h-9 gap-2 font-semibold"
        >
          <SlidersHorizontal className="size-4 text-primary-text" aria-hidden="true" />
          <span>{title}</span>
          {activeCount > 0 ? (
            <Badge variant="default" className="ml-0.5 h-5 min-w-5 px-1.5 text-[11px] tabular-nums">
              {activeCount}
            </Badge>
          ) : null}
        </Button>

        {activeCount > 0 ? (
          <Link
            href={resetHref}
            className="inline-flex items-center gap-1 text-xs font-medium text-destructive-text hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Xóa lọc
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">Chạm để lọc nhanh</span>
        )}
      </div>

      {/* Mobile filter modal */}
      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent className="max-w-md p-5 lg:hidden">
          <DialogHeader className="border-b border-border pb-3">
            <div className="flex items-center justify-between pr-6">
              <DialogTitle className="flex items-center gap-1.5 text-base font-bold">
                <Filter className="size-4 text-primary-text" aria-hidden="true" />
                {title}
              </DialogTitle>
              {activeCount > 0 ? (
                <Link
                  href={resetHref}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-destructive-text hover:underline"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Xóa lọc
                </Link>
              ) : null}
            </div>
          </DialogHeader>
          <div className="mt-4">{children}</div>
        </DialogContent>
      </Dialog>

      {/* Desktop sticky sidebar */}
      <aside className="hidden rounded-xl border border-border bg-surface p-4 lg:sticky lg:top-28 lg:block">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
            <Filter className="size-4 text-primary-text" aria-hidden="true" />
            {title}
          </h2>
          {activeCount > 0 ? (
            <Link
              href={resetHref}
              className="inline-flex items-center gap-1 text-xs font-medium text-destructive-text hover:underline"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              Xóa lọc
            </Link>
          ) : null}
        </div>
        <div className="mt-4">{children}</div>
      </aside>
    </>
  );
}

export function ServiceFilterSidebar({
  categories,
  provinces,
  current,
}: {
  categories: ServiceCategoryItem[];
  provinces: PublicLocationOption[];
  current: {
    q?: string;
    category?: string;
    provinceCode?: string;
    wardCode?: string;
    priceType?: string;
    minPrice?: string;
    maxPrice?: string;
    minRating?: string;
    sort?: string;
  };
}) {
  const [provinceCode, setProvinceCode] = React.useState(current.provinceCode ?? "");
  const [wardCode, setWardCode] = React.useState(current.wardCode ?? "");
  const [minPrice, setMinPrice] = React.useState(current.minPrice ?? "");
  const [maxPrice, setMaxPrice] = React.useState(current.maxPrice ?? "");

  const { data: wards = [], isFetching: wardsLoading } = useQuery({
    queryKey: ["locations-wards", provinceCode],
    queryFn: () => customerClientApi.listWards(provinceCode),
    enabled: Boolean(provinceCode),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const activeCount = [
    current.category,
    current.provinceCode,
    current.wardCode,
    current.priceType,
    current.minPrice || current.maxPrice ? "price" : "",
    current.minRating,
  ].filter(Boolean).length;

  const resetHref = current.q
    ? `/services?q=${encodeURIComponent(current.q)}`
    : "/services";

  return (
    <ResponsiveFilterShell
      title="Bộ lọc dịch vụ"
      activeCount={activeCount}
      resetHref={resetHref}
    >
      <form action="/services" method="get" className="space-y-4 text-xs">
        {current.q ? <input type="hidden" name="q" value={current.q} /> : null}
        {current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}

        {/* Category */}
        <div className="space-y-1.5">
          <Label htmlFor="svc-f-cat" className="text-xs font-semibold">
            Danh mục dịch vụ
          </Label>
          <NativeSelect id="svc-f-cat" name="category" defaultValue={current.category ?? ""}>
            <NativeSelectOption value="">Tất cả danh mục</NativeSelectOption>
            {categories.map((cat) => (
              <NativeSelectOption key={cat.id} value={cat.code || cat.name}>
                {cat.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        {/* Location: Province & Ward */}
        <div className="space-y-2 border-t border-border-subtle pt-3.5">
          <p className="flex items-center gap-1 font-semibold text-foreground">
            <MapPin className="size-3.5 text-primary-text" aria-hidden="true" />
            Khu vực phục vụ
          </p>
          <NativeSelect
            id="svc-f-province"
            name="provinceCode"
            aria-label="Tỉnh / Thành phố"
            value={provinceCode}
            onChange={(e) => {
              setProvinceCode(e.target.value);
              setWardCode("");
            }}
          >
            <NativeSelectOption value="">Toàn quốc</NativeSelectOption>
            {provinces.map((p) => (
              <NativeSelectOption key={p.officialCode} value={p.officialCode}>
                {p.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          {provinceCode && (wardsLoading || wards.length > 0) ? (
            <NativeSelect
              id="svc-f-ward"
              name="wardCode"
              aria-label="Phường / Xã"
              value={wardCode}
              disabled={wardsLoading}
              onChange={(e) => setWardCode(e.target.value)}
            >
              <NativeSelectOption value="">
                {wardsLoading ? "Đang tải phường/xã..." : "Tất cả phường / xã"}
              </NativeSelectOption>
              {wards.map((w) => (
                <NativeSelectOption key={w.officialCode} value={w.officialCode}>
                  {w.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : null}
        </div>

        {/* Price Type */}
        <div className="space-y-1.5 border-t border-border-subtle pt-3.5">
          <Label htmlFor="svc-f-price-type" className="text-xs font-semibold">
            Hình thức giá
          </Label>
          <NativeSelect
            id="svc-f-price-type"
            name="priceType"
            defaultValue={current.priceType ?? ""}
          >
            <NativeSelectOption value="">Tất cả</NativeSelectOption>
            <NativeSelectOption value="FIXED">Giá cố định</NativeSelectOption>
            <NativeSelectOption value="QUOTE_REQUIRED">Báo giá khảo sát</NativeSelectOption>
          </NativeSelect>
        </div>

        {/* Price Range */}
        <div className="space-y-2 border-t border-border-subtle pt-3.5">
          <p className="font-semibold text-foreground">Khoảng giá (₫)</p>
          <div className="grid grid-cols-2 gap-2">
            <Input
              name="minPrice"
              type="number"
              min={0}
              step={50000}
              placeholder="Từ"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-9 text-xs"
            />
            <Input
              name="maxPrice"
              type="number"
              min={0}
              step={50000}
              placeholder="Đến"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "< 300k", min: "", max: "300000" },
              { label: "300k – 1tr", min: "300000", max: "1000000" },
              { label: "> 1tr", min: "1000000", max: "" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinPrice(preset.min);
                  setMaxPrice(preset.max);
                }}
                className="rounded-md border border-border bg-surface-secondary px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary-text cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rating */}
        <div className="space-y-1.5 border-t border-border-subtle pt-3.5">
          <Label htmlFor="svc-f-rating" className="flex items-center gap-1 text-xs font-semibold">
            <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            Đánh giá tối thiểu
          </Label>
          <NativeSelect id="svc-f-rating" name="minRating" defaultValue={current.minRating ?? ""}>
            <NativeSelectOption value="">Tất cả đánh giá</NativeSelectOption>
            <NativeSelectOption value="4.5">Từ 4.5 sao trở lên</NativeSelectOption>
            <NativeSelectOption value="4">Từ 4.0 sao trở lên</NativeSelectOption>
            <NativeSelectOption value="3">Từ 3.0 sao trở lên</NativeSelectOption>
          </NativeSelect>
        </div>

        <Button type="submit" size="sm" className="h-9 w-full font-semibold">
          Áp dụng bộ lọc
        </Button>
      </form>
    </ResponsiveFilterShell>
  );
}

export function ProductFilterSidebar({
  brands,
  categories,
  current,
}: {
  brands: string[];
  categories: Array<{ code: string; label: string }>;
  current: {
    q?: string;
    category?: string;
    brand?: string;
    minPrice?: string;
    maxPrice?: string;
    inStock?: string;
    installable?: string;
    sort?: string;
  };
}) {
  const [minPrice, setMinPrice] = React.useState(current.minPrice ?? "");
  const [maxPrice, setMaxPrice] = React.useState(current.maxPrice ?? "");

  const activeCount = [
    current.category,
    current.brand,
    current.minPrice || current.maxPrice ? "price" : "",
    current.inStock === "true" ? "inStock" : "",
    current.installable === "true" ? "installable" : "",
  ].filter(Boolean).length;

  const resetHref = current.q
    ? `/products?q=${encodeURIComponent(current.q)}`
    : "/products";

  return (
    <ResponsiveFilterShell
      title="Bộ lọc sản phẩm"
      activeCount={activeCount}
      resetHref={resetHref}
    >
      <form action="/products" method="get" className="space-y-4 text-xs">
        {current.q ? <input type="hidden" name="q" value={current.q} /> : null}
        {current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}

        {categories.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor="prd-f-cat" className="text-xs font-semibold">
              Danh mục sản phẩm
            </Label>
            <NativeSelect id="prd-f-cat" name="category" defaultValue={current.category ?? ""}>
              <NativeSelectOption value="">Tất cả danh mục</NativeSelectOption>
              {categories.map((cat) => (
                <NativeSelectOption key={cat.code} value={cat.code}>
                  {cat.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : null}

        {brands.length > 0 ? (
          <div className="space-y-1.5 border-t border-border-subtle pt-3.5">
            <Label htmlFor="prd-f-brand" className="text-xs font-semibold">
              Thương hiệu
            </Label>
            <NativeSelect id="prd-f-brand" name="brand" defaultValue={current.brand ?? ""}>
              <NativeSelectOption value="">Tất cả thương hiệu</NativeSelectOption>
              {brands.map((b) => (
                <NativeSelectOption key={b} value={b}>
                  {b}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : null}

        {/* Price Range */}
        <div className="space-y-2 border-t border-border-subtle pt-3.5">
          <p className="font-semibold text-foreground">Khoảng giá (₫)</p>
          <div className="grid grid-cols-2 gap-2">
            <Input
              name="minPrice"
              type="number"
              min={0}
              step={100000}
              placeholder="Từ"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-9 text-xs"
            />
            <Input
              name="maxPrice"
              type="number"
              min={0}
              step={100000}
              placeholder="Đến"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "< 500k", min: "", max: "500000" },
              { label: "500k – 3tr", min: "500000", max: "3000000" },
              { label: "> 3tr", min: "3000000", max: "" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinPrice(preset.min);
                  setMaxPrice(preset.max);
                }}
                className="rounded-md border border-border bg-surface-secondary px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary-text cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Availability & Installation */}
        <div className="space-y-2.5 border-t border-border-subtle pt-3.5">
          <p className="font-semibold text-foreground">Tùy chọn</p>
          <label className="flex cursor-pointer items-center gap-2 text-foreground">
            <input
              type="checkbox"
              name="inStock"
              value="true"
              defaultChecked={current.inStock === "true"}
              className="size-4 rounded border-border accent-primary"
            />
            <span>Chỉ hiện sản phẩm còn hàng</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-foreground">
            <input
              type="checkbox"
              name="installable"
              value="true"
              defaultChecked={current.installable === "true"}
              className="size-4 rounded border-border accent-primary"
            />
            <span>Hỗ trợ lắp đặt tại nhà</span>
          </label>
        </div>

        <Button type="submit" size="sm" className="h-9 w-full font-semibold">
          Áp dụng bộ lọc
        </Button>
      </form>
    </ResponsiveFilterShell>
  );
}
