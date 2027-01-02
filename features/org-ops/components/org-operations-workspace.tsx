"use client";

import * as React from "react";
import type { PaginationMeta } from "@/shared/api/api-envelope";
import { formatDate, formatDateTime, formatShortId, formatVnd } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { StatusBadge } from "@/shared/ui/status-badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/shared/ui/table";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  buildOperationCaseHref,
  REQUEST_STATUSES,
  type OperationCase,
} from "../lib/operation-cases";
import { formatBookingServiceName, getServiceCategoryLabel } from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import { useIsMobile } from "@/shared/hooks/use-mobile";

export const BOOKING_STATUS_OPTIONS = {
  REQUESTED: "Chờ điều phối",
  ASSIGNED: "Đã điều phối",
  IN_PROGRESS: "Đang thực hiện",
  WAITING_FOR_PARTS: "Chờ linh kiện",
  COMPLETED_PENDING_ACCEPTANCE: "Chờ nghiệm thu",
  REVISION_REQUESTED: "Yêu cầu làm lại",
  DISPUTED: "Tranh chấp",
  COMPLETED: "Đã hoàn thành",
  ACCEPTED: "Đã nghiệm thu",
  CANCELLED: "Đã hủy",
  CUSTOMER_NO_SHOW: "Khách vắng mặt",
  CLOSED_UNRESOLVED: "Đã đóng",
} as const;

export const BOOKING_PURPOSE_OPTIONS = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  MAINTENANCE: "Bảo dưỡng định kỳ",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Bảo hành",
} as const;

function resolvePrimaryBooking(serviceCase: OperationCase) {
  const req = serviceCase.request;
  if (req?.repairBookingId) {
    const repair = serviceCase.bookings.find((b) => b.id === req.repairBookingId);
    if (repair) return repair;
  }
  if (req?.diagnosticBookingId) {
    const diag = serviceCase.bookings.find((b) => b.id === req.diagnosticBookingId);
    if (diag) return diag;
  }
  return serviceCase.bookings[0] ?? null;
}

function resolveCasePriceLabel(serviceCase: OperationCase): string {
  const booking = resolvePrimaryBooking(serviceCase);
  if (booking && booking.totalAmount > 0) {
    return formatVnd(booking.totalAmount);
  }
  if (serviceCase.request?.agreedFixedPrice && serviceCase.request.agreedFixedPrice > 0) {
    return formatVnd(serviceCase.request.agreedFixedPrice);
  }
  if (serviceCase.request?.priceType === "QUOTE_REQUIRED") {
    return "Chờ báo giá";
  }
  return "Chưa chốt giá";
}

export function OrgOperationsWorkspace({
  items,
  pagination,
  error,
}: {
  organizationId: string;
  items: OperationCase[];
  pagination: PaginationMeta;
  error?: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const isMobile = useIsMobile();
  const retained = Object.fromEntries(new URLSearchParams(params?.toString()).entries());
  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
  );
  const requestStatuses = Object.fromEntries(
    items
      .filter((item) => item.request)
      .map((item) => [
        item.status,
        REQUEST_STATUSES[item.status as keyof typeof REQUEST_STATUSES] ?? item.status,
      ])
  );

  return (
    <div className="min-w-0 space-y-5">
      <form
        key={params?.toString() ?? "default"}
        action="/org/operations"
        className="flex flex-wrap items-end gap-3"
      >
        <label className="grid min-w-0 basis-full gap-1 text-sm sm:flex-1 sm:basis-64">
          Tìm hồ sơ
          <Input
            name="search"
            defaultValue={params?.get("search") ?? ""}
            placeholder="Khách hàng, mã hồ sơ, dịch vụ"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Hàng đợi
          <NativeSelect
            name="queue"
            defaultValue={params?.get("queue") ?? "all"}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          >
            <NativeSelectOption value="all">Tất cả</NativeSelectOption>
            <NativeSelectOption value="active">Đang xử lý</NativeSelectOption>
            <NativeSelectOption value="history">Lịch sử</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Trạng thái
          <NativeSelect
            name="status"
            defaultValue={params?.get("status") ?? ""}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          >
            <NativeSelectOption value="">Tất cả trạng thái</NativeSelectOption>
            {Object.entries({ ...requestStatuses, ...BOOKING_STATUS_OPTIONS }).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <Button type="submit">Tìm hồ sơ</Button>
      </form>

      {error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive p-4">
          <p>Không thể tải hồ sơ. {error}</p>
          <Button variant="outline" onClick={() => router.refresh()}>
            Tải lại
          </Button>
        </div>
      ) : null}

      <section aria-label="Danh sách hồ sơ" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            Hồ sơ dịch vụ <span className="text-muted-foreground">({pagination.totalItems})</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Nhấn vào badge trạng thái hoặc mã hồ sơ để mở trang xử lý chi tiết.
          </p>
        </div>

        {!items.length && !error ? (
          <p className="rounded-lg border border-border py-8 text-center text-sm text-muted-foreground">
            Không có hồ sơ phù hợp. Thử đổi hàng đợi hoặc từ khóa.
          </p>
        ) : isMobile ? (
          <div className="space-y-3" data-testid="operations-mobile-cards">
            {items.map((c) => {
              const req = c.request;
              const primaryBooking = resolvePrimaryBooking(c);
              const detailHref = buildOperationCaseHref(c.key, retained);
              const rawId = req?.id ?? primaryBooking?.id ?? "";
              const customerName =
                req?.requesterName ?? primaryBooking?.customerName ?? "Khách hàng";
              const address =
                req?.address ?? primaryBooking?.address ?? "Chưa có địa chỉ";
              const serviceTitle = req
                ? getServiceCategoryLabel(req.serviceCategory, categoryLookup)
                : formatBookingServiceName(
                    primaryBooking?.serviceName ?? "Dịch vụ",
                    categoryLookup
                  );
              const scheduleRaw =
                primaryBooking?.scheduledAt ?? req?.preferredStart ?? null;
              const techName = primaryBooking?.technicianName;
              const isRequestOnly = Boolean(req && !c.bookings.length);

              return (
                <div
                  key={c.key}
                  className="space-y-2.5 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={detailHref}
                          className="font-mono text-xs font-semibold text-primary hover:underline"
                        >
                          #{formatShortId(rawId)}
                        </Link>
                        <Badge variant="outline" className="text-xs">
                          {req
                            ? req.priceType === "FIXED"
                              ? "Giá cố định"
                              : "Cần báo giá"
                            : "Lịch trực tiếp"}
                        </Badge>
                      </div>
                      <p className="mt-1 font-semibold text-foreground">
                        {serviceTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {customerName} · {address}
                      </p>
                    </div>
                    {isRequestOnly ? (
                      <Badge variant="secondary">
                        {requestStatuses[c.status] ?? c.status}
                      </Badge>
                    ) : (
                      <StatusBadge status={c.status} domain="booking" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                    <div className="space-y-0.5 text-muted-foreground">
                      <p className="tabular-nums">
                        {scheduleRaw ? formatDateTime(scheduleRaw) : "Chưa có khung giờ"}
                        {techName ? ` · KTV: ${techName}` : ""}
                      </p>
                      <p className="font-semibold tabular-nums text-foreground">
                        {resolveCasePriceLabel(c)}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={detailHref}>
                        Chi tiết
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã hồ sơ &amp; Quy trình</TableHead>
                  <TableHead>Khách hàng &amp; Địa chỉ</TableHead>
                  <TableHead>Dịch vụ</TableHead>
                  <TableHead>Trạng thái &amp; Tiến độ</TableHead>
                  <TableHead className="hidden lg:table-cell">Lịch hẹn &amp; KTV</TableHead>
                  <TableHead className="hidden sm:table-cell text-right">Chi phí</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => {
                  const req = c.request;
                  const primaryBooking = resolvePrimaryBooking(c);
                  const detailHref = buildOperationCaseHref(c.key, retained);
                  const rawId = req?.id ?? primaryBooking?.id ?? "";
                  const customerName = req?.requesterName ?? primaryBooking?.customerName ?? "Khách hàng";
                  const address = req?.address ?? primaryBooking?.address ?? "Chưa có địa chỉ";
                  const serviceTitle = req
                    ? getServiceCategoryLabel(req.serviceCategory, categoryLookup)
                    : formatBookingServiceName(primaryBooking?.serviceName ?? "Dịch vụ", categoryLookup);
                  const scheduleRaw = primaryBooking?.scheduledAt ?? req?.preferredStart ?? null;
                  const techName = primaryBooking?.technicianName;
                  const isRequestOnly = Boolean(req && !c.bookings.length);

                  return (
                    <TableRow key={c.key}>
                      <TableCell className="align-top">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={detailHref}
                            className="inline-flex w-fit items-center gap-1.5 font-mono text-xs font-semibold text-primary hover:underline"
                          >
                            #{formatShortId(rawId)}
                          </Link>
                          <div className="flex flex-wrap gap-1">
                            {req ? (
                              <Badge variant="outline" className="text-xs">
                                {req.priceType === "FIXED" ? "Giá cố định" : "Cần báo giá"}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                Lịch trực tiếp
                              </Badge>
                            )}
                          </div>
                          {c.createdAt ? (
                            <span className="text-xs text-muted-foreground tabular-nums">
                              Tạo: {formatDate(c.createdAt)}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>

                      <TableCell className="max-w-55 align-top">
                        <p className="font-medium text-foreground wrap-break-word">{customerName}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground wrap-break-word">
                          {address}
                        </p>
                      </TableCell>

                      <TableCell className="max-w-45 align-top">
                        <p className="font-medium text-foreground wrap-break-word">{serviceTitle}</p>
                        {primaryBooking?.purpose ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {BOOKING_PURPOSE_OPTIONS[
                              primaryBooking.purpose as keyof typeof BOOKING_PURPOSE_OPTIONS
                            ] ?? primaryBooking.purpose}
                          </p>
                        ) : req?.requiresOnsiteSurvey ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">Có khảo sát tại nhà</p>
                        ) : null}
                      </TableCell>

                      <TableCell className="align-top">
                        <div className="flex flex-col items-start gap-1">
                          <Link
                            href={detailHref}
                            aria-label={`Mở hồ sơ ${customerName} (${formatShortId(rawId)})`}
                            className="inline-flex rounded-md transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            {isRequestOnly ? (
                              <Badge variant="secondary">
                                {requestStatuses[c.status] ?? c.status}
                              </Badge>
                            ) : (
                              <StatusBadge status={c.status} domain="booking" />
                            )}
                          </Link>
                          {/* <span className="text-xs text-muted-foreground">{ownerLabel}</span> */}
                        </div>
                      </TableCell>

                      <TableCell className="hidden lg:table-cell align-top">
                        <div className="space-y-0.5 text-xs">
                          <p className="text-foreground tabular-nums">
                            {scheduleRaw ? formatDateTime(scheduleRaw) : "Chưa có khung giờ"}
                          </p>
                          <p className="text-muted-foreground">
                            KTV: {techName ?? "Chưa điều phối"}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell className="hidden sm:table-cell align-top text-right font-medium tabular-nums">
                        {resolveCasePriceLabel(c)}
                      </TableCell>

                      <TableCell className="align-top text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={detailHref}>
                            Chi tiết
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <ServerPagination {...pagination} basePath="/org/operations" searchParams={retained} />
      </section>
    </div>
  );
}
