"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, History } from "lucide-react";
import {
  CREDENTIAL_HISTORY_EVENT_LABELS,
  formatCredentialDate,
  formatCredentialDateTime,
  type CredentialHistoryItem,
} from "@/shared/api/service-categories";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";

export function CredentialHistoryList({
  queryKey,
  fetchHistory,
}: {
  queryKey: readonly unknown[];
  fetchHistory: () => Promise<CredentialHistoryItem[]>;
}) {
  const [expanded, setExpanded] = React.useState(false);

  const historyQuery = useQuery({
    queryKey,
    queryFn: fetchHistory,
    enabled: expanded,
  });

  return (
    <div className="border-t border-border/70 pt-2.5">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex min-h-7 items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <History className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Lịch sử xét duyệt &amp; hết hạn</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {expanded ? (
        <div className="mt-2 space-y-2">
          {historyQuery.isPending ? (
            <div
              className="space-y-1.5"
              role="status"
              aria-busy="true"
              aria-label="Đang tải lịch sử chứng chỉ"
            >
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : historyQuery.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">
              <span>
                {historyQuery.error instanceof Error
                  ? historyQuery.error.message
                  : "Không thể tải lịch sử chứng chỉ."}
              </span>
              <button
                type="button"
                onClick={() => void historyQuery.refetch()}
                className="font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Thử lại
              </button>
            </div>
          ) : (historyQuery.data?.length ?? 0) === 0 ? (
            <p className="text-xs text-muted-foreground">
              Chưa có lịch sử cập nhật cho hồ sơ này.
            </p>
          ) : (
            <ul className="divide-y divide-border/70 rounded-lg border border-border bg-card">
              {(historyQuery.data ?? []).map((entry) => {
                const label =
                  CREDENTIAL_HISTORY_EVENT_LABELS[entry.eventType] ??
                  "Cập nhật hồ sơ";
                const occurred = formatCredentialDateTime(entry.occurredAt);
                const expiry = formatCredentialDate(entry.expiresAt);
                const variant =
                  entry.eventType === "VERIFIED"
                    ? "success"
                    : entry.eventType === "REJECTED" ||
                        entry.eventType === "REVOKED" ||
                        entry.eventType === "EXPIRED"
                      ? "destructive"
                      : "outline";
                const fileNames = entry.documents
                  .map((d) => d.fileName?.trim())
                  .filter((n): n is string => Boolean(n));
                return (
                  <li key={entry.id} className="space-y-1 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={variant} className="text-xs">
                        {label}
                      </Badge>
                      {occurred ? (
                        <span className="tabular-nums text-xs text-muted-foreground">
                          {occurred}
                        </span>
                      ) : null}
                    </div>
                    {entry.reason ? (
                      <p className="text-foreground">{entry.reason}</p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      {expiry ? <span>Hết hạn: {expiry}</span> : null}
                      {fileNames.length > 0 ? (
                        <span className="min-w-0 max-w-full truncate">
                          Tệp ({fileNames.length}): {fileNames.join(", ")}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
