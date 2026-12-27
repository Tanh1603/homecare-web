"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

export function HomeSearchBar() {
  const [target, setTarget] = React.useState<"services" | "products">("services");

  return (
    <div className="mt-6 space-y-2.5">
      <div
        role="tablist"
        aria-label="Chọn loại tìm kiếm"
        className="inline-flex rounded-lg border border-border bg-surface-secondary p-1 text-xs font-medium"
      >
        <button
          type="button"
          role="tab"
          aria-selected={target === "services"}
          onClick={() => setTarget("services")}
          className={cn(
            "rounded-md px-3 py-1.5 transition-colors",
            target === "services"
              ? "bg-surface text-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Dịch vụ
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={target === "products"}
          onClick={() => setTarget("products")}
          className={cn(
            "rounded-md px-3 py-1.5 transition-colors",
            target === "products"
              ? "bg-surface text-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Thiết bị & linh kiện
        </button>
      </div>

      <form
        action={target === "services" ? "/services" : "/products"}
        method="get"
        className="flex flex-col gap-2 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            name="q"
            type="search"
            placeholder={
              target === "services"
                ? "Tìm dịch vụ (vệ sinh máy lạnh, sửa tủ lạnh, máy giặt...)"
                : "Tìm sản phẩm, thương hiệu, mã linh kiện..."
            }
            className="h-12 pl-10 bg-background text-sm sm:text-base"
          />
        </div>
        <Button type="submit" className="h-12 px-6 text-sm font-semibold">
          Tìm kiếm
        </Button>
      </form>
    </div>
  );
}
