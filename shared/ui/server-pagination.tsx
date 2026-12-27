import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
} from "@/shared/ui/pagination";

export function ServerPagination({
  page,
  totalPages,
  totalItems,
  basePath,
  searchParams,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  basePath: string;
  searchParams?: Record<string, string | undefined>;
}) {
  if (totalPages <= 1 && totalItems === 0) return null;

  function buildHref(targetPage: number): string {
    const params = new URLSearchParams();
    if (searchParams) {
      for (const [k, v] of Object.entries(searchParams)) {
        if (v && k !== "page") params.set(k, v);
      }
    }
    params.set("page", String(targetPage));
    return `${basePath}?${params.toString()}`;
  }

  const safeTotal = Math.max(1, totalPages);
  const prevDisabled = page <= 1;
  const nextDisabled = page >= safeTotal;
  const range = getPaginationRange(page, safeTotal);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-muted-foreground">
      <span>
        Trang <strong className="text-foreground">{page}</strong> /{" "}
        <strong className="text-foreground">{safeTotal}</strong>{" "}
        ({totalItems} bản ghi)
      </span>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            {prevDisabled ? (
              <span
                aria-disabled="true"
                aria-label="Trang trước"
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-muted-foreground/50 select-none"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Trước</span>
              </span>
            ) : (
              <PaginationPrevious asChild>
                <Link href={buildHref(page - 1)}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Trước</span>
                </Link>
              </PaginationPrevious>
            )}
          </PaginationItem>

          {range.map((entry, idx) =>
            entry === "ellipsis" ? (
              <PaginationItem key={`ellipsis-${idx}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={entry}>
                <PaginationLink asChild isActive={entry === page}>
                  <Link href={buildHref(entry)}>{entry}</Link>
                </PaginationLink>
              </PaginationItem>
            )
          )}

          <PaginationItem>
            {nextDisabled ? (
              <span
                aria-disabled="true"
                aria-label="Trang sau"
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-muted-foreground/50 select-none"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight className="size-4" aria-hidden="true" />
              </span>
            ) : (
              <PaginationNext asChild>
                <Link href={buildHref(page + 1)}>
                  <span className="hidden sm:inline">Sau</span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </PaginationNext>
            )}
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
