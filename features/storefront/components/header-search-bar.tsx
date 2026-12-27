"use client";

import * as React from "react";
import { Search } from "lucide-react";

export function HeaderSearchBar({ className }: { className?: string }) {
  const [target, setTarget] = React.useState<"services" | "products">("services");

  return (
    <form
      action={target === "services" ? "/services" : "/products"}
      method="get"
      role="search"
      aria-label="Tìm kiếm dịch vụ và sản phẩm"
      className={className}
    >
      <div className="flex h-10 w-full items-center overflow-hidden rounded-lg bg-white p-1 shadow-2xs ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-white/80 dark:bg-surface dark:ring-border">
        <select
          aria-label="Chọn phạm vi tìm kiếm"
          value={target}
          onChange={(e) => setTarget(e.target.value as "services" | "products")}
          className="h-full shrink-0 cursor-pointer rounded-md bg-transparent pl-2.5 pr-1.5 text-xs font-semibold text-foreground outline-none"
        >
          <option value="services">Dịch vụ</option>
          <option value="products">Sản phẩm</option>
        </select>

        <span className="mx-1.5 h-4 w-px shrink-0 bg-border" aria-hidden="true" />

        <input
          name="q"
          type="search"
          placeholder={
            target === "services"
              ? "Tìm dịch vụ (vệ sinh máy lạnh, sửa tủ lạnh...)"
              : "Tìm thiết bị, linh kiện, thương hiệu..."
          }
          className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm text-foreground placeholder:text-muted-foreground outline-none"
        />

        <button
          type="submit"
          aria-label="Tìm kiếm"
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#0F7A3A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B612D] dark:bg-[#15803D] dark:hover:bg-[#166534]"
        >
          <Search className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Tìm</span>
        </button>
      </div>
    </form>
  );
}
