import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/shared/lib/utils";

function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      role="navigation"
      aria-label="Phân trang"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      className={cn("flex flex-row items-center gap-1", className)}
      {...props}
    />
  );
}

function PaginationItem(props: React.ComponentProps<"li">) {
  return <li {...props} />;
}

type PaginationLinkProps = React.ComponentProps<"a"> & {
  isActive?: boolean;
  asChild?: boolean;
};

function PaginationLink({
  asChild,
  isActive,
  className,
  ...props
}: PaginationLinkProps) {
  const Comp = asChild ? Slot : "a";
  return (
    <Comp
      aria-current={isActive ? "page" : props["aria-current"]}
      className={cn(
        "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring tabular-nums",
        isActive
          ? "border-primary bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90"
          : "border-transparent text-foreground hover:border-border hover:bg-secondary",
        className
      )}
      {...props}
    />
  );
}

function PaginationPrevious({
  className,
  children,
  ...props
}: PaginationLinkProps) {
  return (
    <PaginationLink
      aria-label="Trang trước"
      className={cn("gap-1 pl-2.5 pr-3", className)}
      {...props}
    >
      {children ?? (
        <>
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Trước</span>
        </>
      )}
    </PaginationLink>
  );
}

function PaginationNext({
  className,
  children,
  ...props
}: PaginationLinkProps) {
  return (
    <PaginationLink
      aria-label="Trang sau"
      className={cn("gap-1 pl-3 pr-2.5", className)}
      {...props}
    >
      {children ?? (
        <>
          <span className="hidden sm:inline">Sau</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </>
      )}
    </PaginationLink>
  );
}

function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 items-center justify-center text-muted-foreground",
        className
      )}
      {...props}
    >
      <MoreHorizontal className="size-4" />
      <span className="sr-only">Trang khác</span>
    </span>
  );
}

/**
 * Returns compact page numbers with ellipsis markers for shadcn Pagination,
 * e.g. [1, "ellipsis", 4, 5, 6, "ellipsis", 10].
 */
function getPaginationRange(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  const safeTotal = Math.max(1, totalPages);
  const safeCurrent = Math.min(Math.max(1, currentPage), safeTotal);
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];
  const left = Math.max(2, safeCurrent - 1);
  const right = Math.min(safeTotal - 1, safeCurrent + 1);

  if (left > 2) pages.push("ellipsis");
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < safeTotal - 1) pages.push("ellipsis");
  pages.push(safeTotal);
  return pages;
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
};
