"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, RefreshCw, Send, Sparkles, User } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Bubble, BubbleContent } from "@/shared/ui/bubble";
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/shared/ui/input-group";
import { Message, MessageAvatar, MessageContent } from "@/shared/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/shared/ui/message-scroller";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";

const AI_POLL_INTERVAL_MS = 2_000;

const QUICK_SUGGESTIONS = [
  "Máy lạnh kêu to và không mát",
  "Gợi ý linh kiện tụ điều hòa Daikin",
  "Lịch bảo trì máy giặt định kỳ",
];

function AiTaskStatus({
  status,
}: {
  status: "QUEUED" | "RUNNING" | "STREAMING" | "FAILED" | "CANCELLED";
}) {
  const isWorking =
    status === "QUEUED" || status === "RUNNING" || status === "STREAMING";
  return (
    <Bubble variant={status === "FAILED" ? "destructive" : "outline"}>
      <BubbleContent className="inline-flex items-center gap-2 text-xs">
        {isWorking ? <Spinner className="size-3.5" /> : null}
        <span>
          {status === "FAILED"
            ? "Trợ lý gặp lỗi khi xử lý lượt này. Bạn có thể gửi lại."
            : status === "CANCELLED"
              ? "Lượt xử lý đã bị hủy."
              : "Trợ lý đang phân tích yêu cầu..."}
        </span>
      </BubbleContent>
    </Bubble>
  );
}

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
    refetchInterval: (query) => (query.state.data?.busy ? AI_POLL_INTERVAL_MS : false),
    refetchIntervalInBackground: false,
  });

  const turns = messagesView?.items ?? [];
  const isBusy = Boolean(messagesView?.busy) && !msgError;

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

      if (!pendingDraftRef.current || pendingDraftRef.current.text !== text) {
        pendingDraftRef.current = { text, messageId: crypto.randomUUID() };
      }
      const messageId = pendingDraftRef.current.messageId;

      await customerClientApi.createAiRun(convId, {
        message_id: messageId,
        expected_version: expectedVersion,
        message: text,
      });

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
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : convError ? (
            <ErrorState title="Lỗi tải lịch sử AI" onRetry={() => refetchConvs()} />
          ) : conversations.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có cuộc trò chuyện nào.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeId === c.id ? "secondary" : "ghost"}
                    className="w-full justify-start truncate text-xs"
                    onClick={() => {
                      setSelectedId(c.id);
                      pendingDraftRef.current = null;
                    }}
                  >
                    {c.title || `Tư vấn #${c.id.slice(0, 8)}`}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="flex min-h-115 flex-col">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            Trợ lý AI HomeCare
            {isBusy ? (
              <Badge variant="secondary" className="gap-1.5">
                <Spinner className="size-3" />
                Đang xử lý...
              </Badge>
            ) : null}
          </CardTitle>
          {activeId ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => refetchMessages()}
              aria-label="Tải lại hội thoại"
            >
              <RefreshCw />
            </Button>
          ) : null}
        </CardHeader>

        <Separator />

        <CardContent className="flex flex-1 flex-col gap-3 pt-4">
          {!activeId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4">
              <EmptyState
                icon={Sparkles}
                title="Bắt đầu tư vấn cùng AI"
                description="Mô tả sự cố thiết bị để nhận gợi ý dịch vụ sửa chữa, linh kiện tương thích và hướng dẫn bảo trì. Mọi thao tác đặt lịch hoặc tạo đơn đều cần bạn xác nhận."
              />
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_SUGGESTIONS.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sendMut.isPending || isBusy}
                    className="h-auto rounded-full px-3 py-1.5 text-xs font-normal"
                    onClick={() => setDraft(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </div>
          ) : msgLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-12 w-3/4 rounded-xl" />
              <Skeleton className="ml-auto h-12 w-2/3 rounded-xl" />
            </div>
          ) : msgError ? (
            <ErrorState title="Không tải được tin nhắn" onRetry={() => refetchMessages()} />
          ) : turns.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4">
              <EmptyState
                icon={Sparkles}
                title="Cuộc trò chuyện mới"
                description="Chọn một gợi ý nhanh hoặc nhập câu hỏi bên dưới để bắt đầu."
              />
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_SUGGESTIONS.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sendMut.isPending || isBusy}
                    className="h-auto rounded-full px-3 py-1.5 text-xs font-normal"
                    onClick={() => setDraft(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <MessageScrollerProvider>
              <MessageScroller className="max-h-105 flex-1">
              <MessageScrollerViewport>
                <MessageScrollerContent className="gap-4 py-1 pr-2">
                  {turns.map((turn) => (
                    <MessageScrollerItem key={turn.message_id} className="flex flex-col gap-3">
                      <Message align="end">
                        <MessageAvatar className="size-8 bg-secondary text-secondary-foreground">
                          <User className="size-3.5" aria-hidden="true" />
                        </MessageAvatar>
                        <MessageContent>
                          <Bubble align="end" variant="default">
                            <BubbleContent className="whitespace-pre-wrap">
                              {turn.prompt}
                            </BubbleContent>
                          </Bubble>
                        </MessageContent>
                      </Message>

                      <Message align="start">
                        <MessageAvatar className="size-8 bg-primary/10 text-primary">
                          <Sparkles className="size-3.5" aria-hidden="true" />
                        </MessageAvatar>
                        <MessageContent>
                          {turn.reply ? (
                            <Bubble align="start" variant="secondary">
                              <BubbleContent className="whitespace-pre-wrap">
                                {turn.reply}
                              </BubbleContent>
                            </Bubble>
                          ) : (
                            <AiTaskStatus
                              status={
                                turn.status === "COMPLETED" ? "RUNNING" : turn.status
                              }
                            />
                          )}
                          {turn.ui_blocks && turn.ui_blocks.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {turn.ui_blocks.map((blk, idx) => (
                                <Badge
                                  key={`${turn.message_id}-blk-${idx}`}
                                  variant="outline"
                                >
                                  {String(blk.title || blk.name || blk.type)}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  ))}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          )}
        </CardContent>

        <Separator />

        <CardFooter className="pt-4">
          <form onSubmit={handleSend} className="w-full">
            <InputGroup className="bg-background">
              <InputGroupTextarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Mô tả thiết bị hoặc sự cố cần tư vấn..."
                disabled={sendMut.isPending || isBusy}
                className="min-h-10 py-2.5 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!sendMut.isPending && !isBusy && draft.trim()) {
                      handleSend(e);
                    }
                  }
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="submit"
                  variant="default"
                  size="sm"
                  disabled={sendMut.isPending || isBusy || !draft.trim()}
                >
                  {sendMut.isPending ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Send data-icon="inline-start" aria-hidden="true" />
                  )}
                  <span>Gửi</span>
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </form>
        </CardFooter>
      </Card>
    </div>
  );
}
