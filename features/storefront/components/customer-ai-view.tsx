"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, MessageSquarePlus, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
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

const TERMINAL_RUN_STATUSES = new Set(["COMPLETED", "FAILED", "CANCELLED"]);

export function CustomerAiView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const pendingDraftRef = React.useRef<{ text: string; messageId: string } | null>(null);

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
    data: messagesView,
    isLoading: msgLoading,
    isError: msgError,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ["customer-ai-messages", activeId],
    queryFn: () => customerClientApi.listAiMessages(activeId!),
    enabled: Boolean(activeId),
  });

  const turns = messagesView?.items ?? [];
  const isBusy = Boolean(messagesView?.busy);

  const createMut = useMutation({
    mutationFn: () => customerClientApi.createAiConversation(),
    onSuccess: (conv) => {
      toast.success("Đã tạo cuộc trò chuyện tư vấn mới");
      setSelectedId(conv.id);
      pendingDraftRef.current = null;
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Dịch vụ AI tạm thời chưa sẵn sàng"),
  });

  const sendMut = useMutation({
    mutationFn: async (text: string) => {
      let convId = activeId;
      let expectedVersion = messagesView?.version ?? 0;

      if (!convId) {
        const created = await customerClientApi.createAiConversation();
        convId = created.id;
        expectedVersion = 0;
        setSelectedId(convId);
        void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
      }

      // Preserve the exact same message_id across retries of the same draft message
      if (!pendingDraftRef.current || pendingDraftRef.current.text !== text) {
        pendingDraftRef.current = { text, messageId: crypto.randomUUID() };
      }
      const messageId = pendingDraftRef.current.messageId;

      const run = await customerClientApi.createAiRun(convId, {
        message_id: messageId,
        expected_version: expectedVersion,
        message: text,
      });

      if (run.run_id && !TERMINAL_RUN_STATUSES.has(run.status)) {
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 800));
          const polled = await customerClientApi.getAiRun(convId, run.run_id).catch(() => null);
          if (polled && TERMINAL_RUN_STATUSES.has(polled.status)) {
            break;
          }
        }
      }
      return convId;
    },
    onSuccess: (convId) => {
      pendingDraftRef.current = null;
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-messages", convId] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi tin nhắn tới trợ lý AI"),
  });

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sendMut.isPending || isBusy) return;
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
                    onClick={() => {
                      setSelectedId(c.id);
                      pendingDraftRef.current = null;
                    }}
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
            {isBusy ? <Badge variant="secondary">Đang xử lý...</Badge> : null}
          </CardTitle>
          {activeId ? (
            <Button size="sm" variant="ghost" onClick={() => refetchMessages()} aria-label="Tải lại hội thoại">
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
          ) : msgError ? (
            <ErrorState title="Không tải được tin nhắn" onRetry={() => refetchMessages()} />
          ) : turns.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Cuộc trò chuyện mới"
              description="Hãy nhập câu hỏi bên dưới để bắt đầu."
            />
          ) : (
            <div className="flex flex-col gap-4">
              {turns.map((turn) => (
                <div key={turn.message_id} className="flex flex-col gap-2">
                  <div className="ml-auto max-w-[85%] rounded-xl bg-primary px-3.5 py-2.5 text-sm text-primary-foreground whitespace-pre-wrap">
                    {turn.prompt}
                  </div>
                  {turn.reply ? (
                    <div className="max-w-[85%] rounded-xl bg-secondary px-3.5 py-2.5 text-sm text-secondary-foreground whitespace-pre-wrap">
                      {turn.reply}
                    </div>
                  ) : (
                    <div className="max-w-[85%] rounded-xl border border-border bg-card px-3.5 py-2 text-xs text-muted-foreground">
                      {turn.status === "FAILED"
                        ? "Trợ lý gặp lỗi khi xử lý lượt này. Bạn có thể gửi lại."
                        : turn.status === "CANCELLED"
                          ? "Lượt xử lý đã bị hủy."
                          : "Trợ lý đang phân tích yêu cầu..."}
                    </div>
                  )}
                  {turn.ui_blocks && turn.ui_blocks.length > 0 ? (
                    <div className="flex max-w-[85%] flex-wrap gap-2">
                      {turn.ui_blocks.map((blk, idx) => (
                        <Badge key={`${turn.message_id}-blk-${idx}`} variant="outline">
                          {String(blk.title || blk.name || blk.type)}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <CardFooter className="border-t border-border pt-4">
          <form onSubmit={handleSend} className="flex w-full gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Mô tả thiết bị hoặc sự cố cần tư vấn..."
              disabled={sendMut.isPending || isBusy}
            />
            <Button type="submit" disabled={sendMut.isPending || isBusy || !draft.trim()}>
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
