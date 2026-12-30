"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, Clock, MessageSquareText, RefreshCw, Scale } from "lucide-react";
import { disputesHttpApi, type DisputeItem } from "@/features/disputes/api/disputes.http";
import { OrgDisputeResponseDrawer } from "@/features/disputes/components/org-dispute-response-drawer";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { StatusBadge } from "@/shared/ui/status-badge";
import { formatDateTime, formatShortId } from "@/shared/lib/utils";

const STATUS_FILTERS = [
  { value: "ALL", label: "Tất cả" },
  { value: "SUBMITTED", label: "Mới gửi" },
  { value: "AWAITING_PROVIDER_RESPONSE", label: "Chờ phản hồi" },
  { value: "UNDER_REVIEW", label: "Đang xem xét" },
  { value: "RESOLVED", label: "Đã giải quyết" },
  { value: "CLOSED", label: "Đã đóng" },
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  QUALITY: "Chất lượng dịch vụ",
  QUALITY_ISSUE: "Chất lượng dịch vụ",
  NO_SHOW: "Vắng mặt / trễ hẹn",
  PRICING: "Chi phí & báo giá",
  BILLING: "Thanh toán",
  DAMAGE: "Hư hại tài sản",
  WARRANTY: "Bảo hành",
  OTHER: "Khác",
};

function labelCategory(category?: string | null): string {
  if (!category) return "Khác";
  return CATEGORY_LABELS[category.toUpperCase()] ?? category;
}

export function OrgDisputesPanel({ organizationId }: { organizationId: string }) {
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [selectedBookingId, setSelectedBookingId] = React.useState<string | null>(null);

  const disputesQuery = useQuery({
    queryKey: ["org-disputes", organizationId, statusFilter],
    queryFn: () => disputesHttpApi.orgListDisputes(organizationId, statusFilter, 1, 50),
  });

  const disputes = disputesQuery.data ?? [];

  const handleOpen = (item: DisputeItem) => {
    setSelectedBookingId(item.bookingId);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lọc trạng thái khiếu nại">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void disputesQuery.refetch()}
          disabled={disputesQuery.isFetching}
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${disputesQuery.isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {disputesQuery.isPending ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Đang tải danh sách khiếu nại & tranh chấp...
        </Card>
      ) : disputesQuery.isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-6 w-6 text-destructive" />
          <p className="text-sm text-destructive">
            {disputesQuery.error instanceof Error
              ? disputesQuery.error.message
              : "Không thể tải danh sách tranh chấp."}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void disputesQuery.refetch()}>
            Thử lại
          </Button>
        </Card>
      ) : disputes.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <Scale className="h-7 w-7 text-muted-foreground/70" />
          <p className="text-sm font-medium text-foreground">Không có hồ sơ tranh chấp nào</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Khi khách hàng mở khiếu nại đối với lịch hẹn của tổ chức, hồ sơ và hạn phản hồi SLA sẽ xuất hiện tại đây.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden border-border">
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Hồ sơ</th>
                  <th className="px-4 py-3">Danh mục & nội dung</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Hạn phản hồi (SLA)</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {disputes.map((item) => {
                  const needsAction =
                    item.status === "SUBMITTED" || item.status === "AWAITING_PROVIDER_RESPONSE";
                  return (
                    <tr key={item.id} className="transition-colors hover:bg-muted/20">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-mono text-xs font-semibold text-foreground">
                          #{formatShortId(item.id)}
                        </div>
                        <Link
                          href={`/org/operations/${encodeURIComponent(item.bookingId)}`}
                          className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          Lịch #{formatShortId(item.bookingId)}
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </td>
                      <td className="max-w-sm px-4 py-3.5 align-top">
                        <div className="text-xs font-medium text-foreground">
                          {labelCategory(item.category)}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-muted-foreground">
                        {item.slaDueAt ? (
                          <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            <Clock className="h-3.5 w-3.5 text-amber-600" />
                            {formatDateTime(item.slaDueAt)}
                          </span>
                        ) : (
                          <span>Chưa kích hoạt SLA</span>
                        )}
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          Tạo: {formatDateTime(item.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <Button
                          type="button"
                          size="sm"
                          variant={needsAction ? "default" : "outline"}
                          onClick={() => handleOpen(item)}
                        >
                          <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                          {needsAction ? "Phản hồi" : "Xem chi tiết"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <OrgDisputeResponseDrawer
        organizationId={organizationId}
        bookingId={selectedBookingId}
        open={Boolean(selectedBookingId)}
        onClose={() => setSelectedBookingId(null)}
        onSubmitted={() => {
          void disputesQuery.refetch();
        }}
      />
    </div>
  );
}
