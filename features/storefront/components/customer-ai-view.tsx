"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, MessageSquarePlus, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

export function CustomerAiView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");

  const {
    data: conversations = [],
    isLoading: convLoading,
    isError: convError,
    refetch: refetchConvs,
    isFetching: convFetching,
  } = useQuery({
    queryKey: ["customer-ai-conversations"],
    queryFn: () => customerClientApi.listAiConversations(),
  });

  const activeId = selectedId ?? conversations[0]?.id ?? null;

  const {
    data: messages = [],
    isLoading: msgLoading,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ["customer-ai-messages", activeId],
    queryFn: () => customerClientApi.listAiMessages(activeId!),
    enabled: Boolean(activeId),
  });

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

  const sendMut = useMutation({
    mutationFn: async (text: string) => {
      let convId = activeId;
      if (!convId) {
        const created = await customerClientApi.createAiConversation();
        convId = created.id;
        setSelectedId(convId);
        void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
      }
      const run = await customerClientApi.createAiRun(convId, text);
      const runId = run.run_id ?? run.runId ?? run.id;
      if (runId && (!run.assistant_message && !run.message)) {
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => setTimeout(r, 800));
          const polled = await customerClientApi.getAiRun(convId, runId).catch(() => null);
          if (polled && ["completed", "COMPLETED", "failed", "FAILED", "cancelled", "CANCELLED"].includes(polled.status ?? "")) {
            break;
          }
        }
      }
      return convId;
    },
    onSuccess: (convId) => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-messages", convId] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi tin nhắn tới trợ lý AI"),
  });

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sendMut.isPending) return;
    sendMut.mutate(trimmed);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <Card className="h-fit">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-sm">Lịch sử tư vấn</CardTitle>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => refetchConvs()}
            disabled={convFetching}
            aria-label="Làm mới"
          >
            <RefreshCw className={convFetching ? "animate-spin" : undefined} />
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button
            size="sm"
            className="w-full"
            onClick={() => createMut.mutate()}
            disabled={createMut.isPending}
          >
            <MessageSquarePlus data-icon="inline-start" />
            Cuộc trò chuyện mới
          </Button>

          {convLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : convError ? (
            <ErrorState title="Lỗi tải lịch sử AI" onRetry={() => refetchConvs()} />
          ) : conversations.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có cuộc trò chuyện nào.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      activeId === c.id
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
        </CardContent>
      </Card>

      <Card className="flex min-h-[420px] flex-col">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            Trợ lý AI HomeCare
          </CardTitle>
          {activeId ? (
            <Button size="sm" variant="ghost" onClick={() => refetchMessages()}>
              <RefreshCw />
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-3 overflow-y-auto">
          {!activeId ? (
            <EmptyState
              icon={Sparkles}
              title="Bắt đầu tư vấn cùng AI"
              description="Mô tả sự cố thiết bị để nhận gợi ý dịch vụ sửa chữa, linh kiện tương thích và hướng dẫn bảo trì. Mọi thao tác đặt lịch hoặc tạo đơn đều cần bạn xác nhận."
            />
          ) : msgLoading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-3/4" />
              <Skeleton className="ml-auto h-12 w-2/3" />
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Cuộc trò chuyện mới"
              description="Hãy nhập câu hỏi bên dưới để bắt đầu."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {messages.map((m) => {
                const isUser = m.role.toLowerCase() === "user";
                return (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                      isUser
                        ? "ml-auto bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {m.content || m.text || ""}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
        <CardFooter className="border-t border-border pt-4">
          <form onSubmit={handleSend} className="flex w-full gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Mô tả thiết bị hoặc sự cố cần tư vấn..."
              disabled={sendMut.isPending}
            />
            <Button type="submit" disabled={sendMut.isPending || !draft.trim()}>
              {sendMut.isPending ? (
                <LoaderCircle className="animate-spin" data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Send data-icon="inline-start" aria-hidden="true" />
              )}
              Gửi
            </Button>
          </form>
        </CardFooter>
      </Card>
    </div>
  );
}
