"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";

export function CustomerAiView() {
  const queryClient = useQueryClient();
  const { data: conversations = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-ai-conversations"],
    queryFn: () => customerClientApi.listAiConversations(),
  });

  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: () => customerClientApi.createAiConversation(),
    onSuccess: (conv) => {
      toast.success("Đã tạo cuộc trò chuyện tư vấn mới");
      setSelectedId(conv.id);
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Dịch vụ AI tạm thời chưa sẵn sàng"),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Lịch sử tư vấn</h2>
          <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching} aria-label="Làm mới">
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <Button size="sm" className="w-full gap-1.5" onClick={() => createMut.mutate()} disabled={createMut.isPending}>
          <MessageSquarePlus className="size-3.5" />
          Cuộc trò chuyện mới
        </Button>

        {isLoading ? (
          <p className="text-xs text-muted-foreground">Đang tải…</p>
        ) : isError ? (
          <p className="text-xs text-destructive">Không tải được lịch sử AI.</p>
        ) : conversations.length === 0 ? (
          <p className="text-xs text-muted-foreground">Chưa có cuộc trò chuyện nào.</p>
        ) : (
          <ul className="space-y-1.5">
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                    selectedId === c.id
                      ? "bg-primary/10 font-medium text-primary"
                      : "hover:bg-secondary text-foreground"
                  }`}
                >
                  {c.title || `Tư vấn #${c.id.slice(0, 8)}`}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-border bg-surface p-8 text-center space-y-3">
        <Sparkles className="size-10 text-primary" />
        <h2 className="text-lg font-semibold">Trợ lý AI HomeCare</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {selectedId
            ? `Đang mở cuộc trò chuyện #${selectedId.slice(0, 8)}. Khung chat streaming sẽ đồng bộ trực tiếp qua API Gateway /api/v1/ai.`
            : "Tạo hoặc chọn một cuộc trò chuyện để được gợi ý dịch vụ, linh kiện phù hợp và hướng dẫn bảo trì. Mọi thao tác đặt lịch hoặc tạo đơn đều yêu cầu bạn xác nhận."}
        </p>
        <Button onClick={() => createMut.mutate()} disabled={createMut.isPending}>
          {createMut.isPending ? "Đang khởi tạo..." : "Bắt đầu tư vấn mới"}
        </Button>
      </section>
    </div>
  );
}
