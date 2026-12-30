"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Bell, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import {
  resolveNotificationHref,
  type NotificationItem,
} from "@/shared/api/notifications";
import { Badge } from "@/shared/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn, formatDateTime } from "@/shared/lib/utils";

export interface NotificationBellApi {
  getUnreadCount: () => Promise<number>;
  listNotifications: () => Promise<NotificationItem[]>;
  markNotificationRead: (id: string) => Promise<NotificationItem | void>;
  markAllNotificationsRead: () => Promise<Record<string, number> | void>;
}

export function NotificationBellDropdown({
  portal,
  queryKeyPrefix,
  emptyText,
  fallbackTitle,
  api,
}: {
  portal: "customer" | "technician";
  queryKeyPrefix: string;
  emptyText: string;
  fallbackTitle: string;
  api: NotificationBellApi;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<"ALL" | "UNREAD">("ALL");
  const [pendingIds, setPendingIds] = React.useState<ReadonlySet<string>>(
    () => new Set()
  );

  const unreadCountKey = React.useMemo(
    () => [`${queryKeyPrefix}-unread-count`] as const,
    [queryKeyPrefix]
  );
  const listKey = React.useMemo(
    () => [queryKeyPrefix] as const,
    [queryKeyPrefix]
  );

  const { data: unreadCountData } = useQuery({
    queryKey: unreadCountKey,
    queryFn: () => api.getUnreadCount(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const {
    data: notifications = [],
    isLoading: listLoading,
    isFetching: listFetching,
    refetch: refetchList,
  } = useQuery({
    queryKey: listKey,
    queryFn: () => api.listNotifications(),
    enabled: open,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const markReadMut = useMutation({
    mutationFn: (item: NotificationItem) => api.markNotificationRead(item.id),
    onMutate: async (item) => {
      const wasUnread = !item.read;
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });

      const prevReadAt = item.readAt ?? null;
      const nowIso = new Date().toISOString();

      queryClient.setQueryData<NotificationItem[]>(listKey, (current) =>
        current?.map((n) =>
          n.id === item.id ? { ...n, read: true, readAt: n.readAt ?? nowIso } : n
        )
      );

      if (wasUnread) {
        queryClient.setQueryData<number>(unreadCountKey, (current) =>
          typeof current === "number" ? Math.max(0, current - 1) : 0
        );
      }

      return { itemId: item.id, wasUnread, prevReadAt };
    },
    onSuccess: (updated, item) => {
      if (updated && typeof updated === "object" && "id" in updated) {
        queryClient.setQueryData<NotificationItem[]>(listKey, (current) =>
          current?.map((n) => (n.id === item.id ? { ...n, ...updated, read: true } : n))
        );
      }
    },
    onError: (_err, _item, ctx) => {
      if (ctx) {
        queryClient.setQueryData<NotificationItem[]>(listKey, (current) =>
          current?.map((n) =>
            n.id === ctx.itemId
              ? { ...n, read: !ctx.wasUnread, readAt: ctx.prevReadAt }
              : n
          )
        );
        if (ctx.wasUnread) {
          queryClient.setQueryData<number>(unreadCountKey, (current) =>
            typeof current === "number" ? current + 1 : 1
          );
        }
      }
      toast.error("Không thể cập nhật trạng thái thông báo");
    },
    onSettled: (_data, _err, item) => {
      setPendingIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: listKey });
      await queryClient.cancelQueries({ queryKey: unreadCountKey });
      const prevList = queryClient.getQueryData<NotificationItem[]>(listKey);
      const prevCount = queryClient.getQueryData<number>(unreadCountKey);
      const nowIso = new Date().toISOString();

      queryClient.setQueryData<NotificationItem[]>(listKey, (current) =>
        current?.map((n) =>
          n.read ? n : { ...n, read: true, readAt: n.readAt ?? nowIso }
        )
      );
      queryClient.setQueryData<number>(unreadCountKey, 0);

      return { prevList, prevCount };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevList !== undefined) {
        queryClient.setQueryData(listKey, ctx.prevList);
      }
      if (ctx?.prevCount !== undefined) {
        queryClient.setQueryData(unreadCountKey, ctx.prevCount);
      }
      toast.error("Không thể đánh dấu tất cả đã đọc");
    },
  });

  const unreadItems = React.useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );
  const unread =
    typeof unreadCountData === "number" ? unreadCountData : unreadItems.length;
  const visible = filter === "UNREAD" ? unreadItems : notifications;
  const label = unread > 0 ? `Thông báo (${unread} chưa đọc)` : "Thông báo";

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      void queryClient.invalidateQueries({ queryKey: unreadCountKey });
    }
  };

  const handleItemActivate = (item: NotificationItem) => {
    if (!item.read && !pendingIds.has(item.id)) {
      markReadMut.mutate(item);
    }
    const href = resolveNotificationHref(item.deeplink, portal);
    if (href) {
      setOpen(false);
      router.push(href);
    }
  };

  const handleRefresh = () => {
    void refetchList();
    void queryClient.invalidateQueries({ queryKey: unreadCountKey });
  };

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 cursor-pointer"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-none text-white shadow-xs tabular-nums"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="border-b border-border px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-foreground">Thông báo</span>
              {unread > 0 ? (
                <Badge variant="secondary" className="text-[11px] tabular-nums">
                  {unread} mới
                </Badge>
              ) : null}
            </div>
            <div className="flex items-center gap-2.5">
              {unread > 0 ? (
                <button
                  type="button"
                  disabled={markAllReadMut.isPending}
                  onClick={() => markAllReadMut.mutate()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                  Đọc tất cả
                </button>
              ) : null}
              <button
                type="button"
                disabled={listFetching}
                onClick={handleRefresh}
                className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-50 cursor-pointer"
              >
                {listFetching ? "Đang tải..." : "Làm mới"}
              </button>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                filter === "ALL"
                  ? "bg-primary/15 text-primary-text"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setFilter("UNREAD")}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                filter === "UNREAD"
                  ? "bg-primary/15 text-primary-text"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              Chưa đọc{unread > 0 ? ` (${unread})` : ""}
            </button>
          </div>
        </div>

        <div className="max-h-105 overflow-y-auto divide-y divide-border-subtle">
          {listLoading && notifications.length === 0 ? (
            <div className="space-y-2.5 p-3.5">
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
              <Skeleton className="h-14 w-full rounded-lg" />
            </div>
          ) : visible.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              {filter === "UNREAD"
                ? "Bạn đã đọc hết tất cả thông báo."
                : emptyText}
            </div>
          ) : (
            visible.map((n) => {
              const bodyText = n.body || n.message;
              const isItemPending = pendingIds.has(n.id);
              return (
                <div
                  key={n.id}
                  onClick={() => handleItemActivate(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleItemActivate(n);
                    }
                  }}
                  className={cn(
                    "flex items-start justify-between gap-2.5 px-3.5 py-3 text-xs transition-colors hover:bg-surface-secondary cursor-pointer",
                    !n.read && "bg-accent/35"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {!n.read ? (
                        <span
                          className="size-2 shrink-0 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                      <p
                        className={cn(
                          "truncate text-xs",
                          n.read
                            ? "text-muted-foreground"
                            : "font-semibold text-foreground"
                        )}
                      >
                        {n.title || fallbackTitle}
                      </p>
                    </div>
                    {bodyText ? (
                      <p className="mt-1 line-clamp-2 text-muted-foreground">
                        {bodyText}
                      </p>
                    ) : null}
                    {n.createdAt ? (
                      <p className="mt-1 text-[11px] text-muted-foreground/80">
                        {formatDateTime(n.createdAt)}
                      </p>
                    ) : null}
                  </div>
                  {!n.read ? (
                    <button
                      type="button"
                      disabled={isItemPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        markReadMut.mutate(n);
                      }}
                      aria-label="Đánh dấu đã đọc"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-primary-text hover:bg-secondary disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="size-3" aria-hidden="true" />
                      Đọc
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
