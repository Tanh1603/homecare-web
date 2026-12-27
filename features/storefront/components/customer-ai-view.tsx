"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Copy,
  Cpu,
  ImagePlus,
  MapPin,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  customerClientApi,
  type AiUiBlock,
} from "@/features/storefront/api/storefront.client";
import {
  AiExpandableBookingCard,
  AiExpandableOrderCard,
  AiExpandableProductCard,
  AiExpandableServiceCard,
  AiInlineBookingFormCard,
  AiInlineBookingResultCard,
  AiMaintenanceActionCard,
  AiMaintenancePlanCard,
  AiQuotationCard,
  loadPersistedInlineResults,
  savePersistedInlineResult,
  type InChatBookingResult,
} from "@/features/storefront/components/ai-inline-cards";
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
const CONFIRM_SHORTCUT_RE =
  /^(ok|oke|okay|đồng ý|đặt luôn|đặt luôn đi|xác nhận|chốt)$/i;

const QUICK_SUGGESTIONS = [
  "Máy lạnh kêu to và không mát",
  "Liệt kê thiết bị trong nhà của tôi",
  "Tìm dịch vụ vệ sinh máy lạnh 1 HP",
  "Gợi ý linh kiện tụ điều hòa Daikin",
];

function strVal(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

const MAX_AI_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface PendingAiImage {
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
}

interface StructuredSelectionPayload {
  message: string;
  selection_kind: string;
  selected_ref?: string | null;
  address_id?: string | null;
}

function AiSecondaryBlockCard({
  block,
  onQuickPrompt,
  onSelectStructured,
  disabled,
}: {
  block: AiUiBlock;
  onQuickPrompt: (prompt: string) => void;
  onSelectStructured: (payload: StructuredSelectionPayload) => void;
  disabled: boolean;
}) {
  const title = strVal(block.title) || strVal(block.name) || block.type;
  const subtitle = strVal(block.subtitle);
  const resourceId = strVal(block.resource_id);
  const selectionRef = strVal(block.selection_ref);
  const status = strVal(block.status);

  if (block.type === "device_choice") {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Cpu className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </p>
          {subtitle ? (
            <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          className="h-7 shrink-0 px-2.5 text-xs"
          onClick={() => {
            if (selectionRef) {
              onSelectStructured({
                message: `Chọn thiết bị: ${title}`,
                selection_kind: "device",
                selected_ref: selectionRef,
              });
            } else {
              onQuickPrompt(`Tìm dịch vụ sửa chữa phù hợp cho thiết bị ${title}`);
            }
          }}
        >
          Chọn thiết bị
        </Button>
      </div>
    );
  }

  if (block.type === "saved_address_choice") {
    const addressId = strVal(block.address_id) || resourceId;
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </p>
          {subtitle ? (
            <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !addressId}
          className="h-7 shrink-0 px-2.5 text-xs"
          onClick={() => {
            if (addressId) {
              onSelectStructured({
                message: `Chọn địa chỉ: ${title}`,
                selection_kind: "saved_address",
                address_id: addressId,
              });
            }
          }}
        >
          Chọn địa chỉ
        </Button>
      </div>
    );
  }

  if (block.type === "diagnostic_card") {
    const safetyStatus = strVal(block.safety_status);
    const isHazard = safetyStatus === "hazard";
    const observations = strArray(block.observations);
    const causes = strArray(block.possible_causes);
    const missing = strArray(block.missing_information);
    const nextStep = strVal(block.recommended_next_step);
    const rawSources = Array.isArray(block.sources)
      ? (block.sources as Array<Record<string, unknown>>).filter(
          (s) => typeof s.url === "string" && /^https?:\/\//i.test(s.url)
        )
      : [];
    return (
      <div
        className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
          isHazard
            ? "border-destructive/50 bg-destructive/5"
            : "border-primary/30 bg-primary/5"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-semibold text-foreground">
            {isHazard ? (
              <AlertTriangle className="size-4 text-destructive" aria-hidden="true" />
            ) : (
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
            )}
            {title}
          </p>
          <Badge variant={isHazard ? "destructive" : "secondary"} className="text-[10px]">
            {isHazard ? "Cảnh báo nguy hiểm" : "Cần kiểm tra kỹ thuật"}
          </Badge>
        </div>
        {observations.length > 0 ? (
          <div>
            <p className="font-medium text-foreground">Ghi nhận:</p>
            <ul className="mt-0.5 list-disc pl-4 text-muted-foreground space-y-0.5">
              {observations.map((obs, i) => (
                <li key={i}>{obs}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {causes.length > 0 ? (
          <div>
            <p className="font-medium text-foreground">Nguyên nhân có thể:</p>
            <ul className="mt-0.5 list-disc pl-4 text-muted-foreground space-y-0.5">
              {causes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {missing.length > 0 ? (
          <div>
            <p className="font-medium text-foreground">Thông tin cần bổ sung:</p>
            <ul className="mt-0.5 list-disc pl-4 text-muted-foreground space-y-0.5">
              {missing.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {nextStep ? (
          <p className="rounded bg-background/80 px-2.5 py-1.5 font-medium text-foreground">
            Bước tiếp theo: {nextStep}
          </p>
        ) : null}
        {rawSources.length > 0 ? (
          <details className="rounded-lg border border-border bg-background/70 px-2.5 py-2">
            <summary className="cursor-pointer font-medium text-foreground">
              Nguồn tham khảo ({rawSources.length})
            </summary>
            <ul className="mt-2 space-y-2">
              {rawSources.map((src, i) => (
                <li key={i} className="space-y-0.5 border-t border-border/60 pt-1.5 first:border-t-0 first:pt-0">
                  <a
                    href={String(src.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary hover:underline"
                  >
                    {strVal(src.title) || String(src.url)}
                  </a>
                  {strVal(src.publisher) ? (
                    <p className="text-[11px] text-muted-foreground">
                      Nguồn: {strVal(src.publisher)}
                      {strVal(src.applicable_models) ? ` · Model: ${strVal(src.applicable_models)}` : ""}
                    </p>
                  ) : null}
                  {strVal(src.excerpt) ? (
                    <p className="text-[11px] text-muted-foreground">{strVal(src.excerpt)}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {!isHazard ? (
          <div className="pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={disabled}
              className="h-7 px-2.5 text-xs"
              onClick={() => onQuickPrompt("Tìm dịch vụ sửa chữa phù hợp với tình trạng vừa chẩn đoán")}
            >
              Tìm dịch vụ phù hợp
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (block.type === "warranty_card" || block.type === "maintenance_card") {
    const dueOrEnd = strVal(block.ends_on) || strVal(block.due_on);
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-semibold text-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {[subtitle, dueOrEnd ? `Hạn: ${dueOrEnd}` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {status ? <Badge variant="outline">{status}</Badge> : null}
          {block.type === "maintenance_card" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              className="h-7 px-2 text-xs"
              onClick={() => onQuickPrompt(`Tìm dịch vụ bảo dưỡng cho ${title}`)}
            >
              Đặt dịch vụ
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <Badge variant="outline" className="font-normal">
      {title}
    </Badge>
  );
}

function AiTaskStatus({
  status,
  onRetry,
}: {
  status: "QUEUED" | "RUNNING" | "STREAMING" | "FAILED" | "CANCELLED";
  onRetry?: () => void;
}) {
  const isWorking =
    status === "QUEUED" || status === "RUNNING" || status === "STREAMING";
  return (
    <Bubble variant={status === "FAILED" ? "destructive" : "outline"}>
      <BubbleContent className="inline-flex flex-wrap items-center gap-2 text-xs">
        {isWorking ? <Spinner className="size-3.5" /> : null}
        <span>
          {status === "FAILED"
            ? "Trợ lý gặp lỗi khi xử lý lượt này. Bạn có thể thử gửi lại."
            : status === "CANCELLED"
              ? "Lượt xử lý đã bị hủy."
              : "Trợ lý đang phân tích yêu cầu..."}
        </span>
        {status === "FAILED" && onRetry ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-6 px-2 text-[11px]"
            onClick={onRetry}
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Gửi lại
          </Button>
        ) : null}
      </BubbleContent>
    </Bubble>
  );
}

export function CustomerAiView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [pendingImage, setPendingImage] = React.useState<PendingAiImage | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingDraftRef = React.useRef<{ text: string; messageId: string } | null>(null);

  // Inline form state scoped by conversationId -> cardKey -> serviceId
  const [openFormsByConv, setOpenFormsByConv] = React.useState<
    Record<string, Record<string, string>>
  >({});
  // Completed read-only results scoped by conversationId -> cardKey -> InChatBookingResult
  const [resultsByConv, setResultsByConv] = React.useState<
    Record<string, Record<string, InChatBookingResult>>
  >({});
  const [clarificationHint, setClarificationHint] = React.useState<string | null>(null);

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

  const turns = React.useMemo(
    () => messagesView?.items ?? [],
    [messagesView?.items]
  );
  const isBusy = Boolean(messagesView?.busy) && !msgError;

  const convKey = activeId ?? "__draft__";
  const persistedForConv = React.useMemo(
    () => (activeId ? loadPersistedInlineResults(activeId) : {}),
    [activeId]
  );
  const activeConvResults = React.useMemo(
    () => ({
      ...persistedForConv,
      ...(resultsByConv[convKey] ?? {}),
    }),
    [persistedForConv, resultsByConv, convKey]
  );
  const activeConvForms = openFormsByConv[convKey] ?? {};

  const latestServiceProposals = (() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      const blocks = turn?.ui_blocks ?? [];
      const found: Array<{ cardKey: string; serviceId: string }> = [];
      blocks.forEach((blk, idx) => {
        const rid = strVal(blk.resource_id);
        if (blk.type === "service_card" && rid) {
          const cardKey = `${turn.message_id}:svc:${idx}:${rid}`;
          if (!activeConvResults[cardKey]) {
            found.push({ cardKey, serviceId: rid });
          }
        }
      });
      if (found.length > 0) return found;
    }
    return [];
  })();

  const latestDetectedDeviceId = (() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      const prompt = (turns[i]?.prompt ?? "").toLowerCase();
      const blocks = turns[i]?.ui_blocks ?? [];
      const devices = blocks.filter((b) => b.type === "device_choice" && strVal(b.resource_id));
      if (devices.length === 1) return strVal(devices[0]?.resource_id);
      for (const d of devices) {
        const dTitle = (strVal(d.title) ?? "").toLowerCase();
        if (dTitle && prompt.includes(dTitle.slice(0, 12))) {
          return strVal(d.resource_id);
        }
      }
    }
    return null;
  })();

  function openInlineBookingForm(cardKey: string, serviceId: string) {
    if (activeConvResults[cardKey]) return;
    setClarificationHint(null);
    setOpenFormsByConv((prev) => ({
      ...prev,
      [convKey]: { ...(prev[convKey] ?? {}), [cardKey]: serviceId },
    }));
  }

  function closeInlineBookingForm(cardKey: string) {
    setOpenFormsByConv((prev) => {
      const nextConv = { ...(prev[convKey] ?? {}) };
      delete nextConv[cardKey];
      return { ...prev, [convKey]: nextConv };
    });
  }

  function recordCompletedBooking(result: InChatBookingResult) {
    closeInlineBookingForm(result.cardKey);
    setResultsByConv((prev) => ({
      ...prev,
      [convKey]: { ...(prev[convKey] ?? {}), [result.cardKey]: result },
    }));
    if (activeId) {
      savePersistedInlineResult(activeId, result);
    }
  }

  const createMut = useMutation({
    mutationFn: () => customerClientApi.createAiConversation(),
    onSuccess: (conv) => {
      toast.success("Đã tạo cuộc trò chuyện tư vấn mới");
      setSelectedId(conv.id);
      setClarificationHint(null);
      pendingDraftRef.current = null;
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Dịch vụ AI tạm thời chưa sẵn sàng"),
  });

  const sendMut = useMutation({
    mutationFn: async (payload: {
      text: string;
      turn_type?: "text" | "selection" | "control";
      selection_kind?: string | null;
      selected_ref?: string | null;
      address_id?: string | null;
      image?: PendingAiImage | null;
    }) => {
      let convId = activeId;
      let expectedVersion = messagesView?.version ?? 0;

      if (!convId) {
        const created = await customerClientApi.createAiConversation();
        convId = created.id;
        expectedVersion = 0;
        setSelectedId(convId);
        void queryClient.invalidateQueries({ queryKey: ["customer-ai-conversations"] });
      }

      if (!pendingDraftRef.current || pendingDraftRef.current.text !== payload.text) {
        pendingDraftRef.current = { text: payload.text, messageId: crypto.randomUUID() };
      }
      const messageId = pendingDraftRef.current.messageId;

      await customerClientApi.createAiRun(convId, {
        message_id: messageId,
        expected_version: expectedVersion,
        message: payload.text,
        turn_type: payload.turn_type ?? "text",
        selection_kind: payload.selection_kind ?? undefined,
        selected_ref: payload.selected_ref ?? undefined,
        address_id: payload.address_id ?? undefined,
        image_base64: payload.image?.base64 ?? undefined,
        image_mime_type: payload.image?.mimeType ?? undefined,
      });

      return convId;
    },
    onSuccess: (convId) => {
      pendingDraftRef.current = null;
      setDraft("");
      setPendingImage(null);
      setClarificationHint(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-ai-messages", convId] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi tin nhắn tới trợ lý AI"),
  });

  const cancelMut = useMutation({
    mutationFn: async () => {
      if (!activeId || !messagesView?.active_run_id) return;
      await customerClientApi.cancelAiRun(activeId, messagesView.active_run_id);
    },
    onSuccess: () => {
      toast.info("Đã gửi yêu cầu dừng phản hồi AI");
      if (activeId) {
        void queryClient.invalidateQueries({ queryKey: ["customer-ai-messages", activeId] });
      }
    },
    onError: () => toast.error("Không thể dừng lượt xử lý hiện tại"),
  });

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      toast.error("Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WEBP.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_AI_IMAGE_BYTES) {
      toast.error("Ảnh vượt quá giới hạn 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] ?? "" : "";
      if (!base64) return;
      setPendingImage({
        name: file.name,
        mimeType: file.type,
        base64,
        previewUrl: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  }

  function sendPrompt(text: string) {
    const trimmed = text.trim();
    if ((!trimmed && !pendingImage) || sendMut.isPending || isBusy) return;

    const finalMessage = trimmed || "Hãy phân tích hình ảnh thiết bị này giúp tôi.";

    // Conversation shortcut: "OK" / "đặt luôn" / "xác nhận" opens inline confirmation form
    // (never auto-submits; asks for clarification if multiple proposals are active)
    if (!pendingImage && CONFIRM_SHORTCUT_RE.test(finalMessage) && latestServiceProposals.length > 0) {
      setDraft("");
      if (latestServiceProposals.length === 1) {
        const target = latestServiceProposals[0]!;
        openInlineBookingForm(target.cardKey, target.serviceId);
      } else {
        setClarificationHint(
          `Hiện có ${latestServiceProposals.length} dịch vụ đang được gợi ý. Vui lòng bấm "Đặt lịch ngay" trên đúng thẻ dịch vụ bạn muốn đặt.`
        );
      }
      return;
    }

    setClarificationHint(null);
    sendMut.mutate({ text: finalMessage, turn_type: "text", image: pendingImage });
  }

  function sendStructuredSelection(payload: StructuredSelectionPayload) {
    if (sendMut.isPending || isBusy) return;
    setClarificationHint(null);
    sendMut.mutate({
      text: payload.message,
      turn_type: "selection",
      selection_kind: payload.selection_kind,
      selected_ref: payload.selected_ref,
      address_id: payload.address_id,
    });
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    sendPrompt(draft);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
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
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto pr-1">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeId === c.id ? "secondary" : "ghost"}
                    className="w-full justify-start truncate text-xs"
                    onClick={() => {
                      setSelectedId(c.id);
                      setClarificationHint(null);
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

      <Card className="flex min-h-[600px] flex-col">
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
                description="Mô tả sự cố thiết bị để nhận gợi ý dịch vụ sửa chữa, linh kiện tương thích và đặt lịch ngay trong khung chat. Mọi thao tác đều cần bạn xác nhận."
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
                    onClick={() => sendPrompt(item)}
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
                    onClick={() => sendPrompt(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <MessageScrollerProvider>
              <MessageScroller className="max-h-[540px] flex-1">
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
                              <BubbleContent className="whitespace-pre-wrap text-sm">
                                {turn.prompt}
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>

                        <Message align="start">
                          <MessageAvatar className="size-8 bg-primary/10 text-primary">
                            <Sparkles className="size-3.5" aria-hidden="true" />
                          </MessageAvatar>
                          <MessageContent className="w-full max-w-2xl space-y-2.5">
                            {turn.reply ? (
                              <div className="space-y-1">
                                <Bubble align="start" variant="secondary">
                                  <BubbleContent className="whitespace-pre-wrap text-sm leading-relaxed">
                                    {turn.reply}
                                  </BubbleContent>
                                </Bubble>
                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px] text-muted-foreground"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(turn.reply ?? "");
                                      toast.success("Đã sao chép nội dung trả lời");
                                    }}
                                  >
                                    <Copy className="size-3" aria-hidden="true" />
                                    Sao chép
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <AiTaskStatus
                                status={
                                  turn.status === "COMPLETED" ? "RUNNING" : turn.status
                                }
                                onRetry={
                                  turn.status === "FAILED"
                                    ? () => sendPrompt(turn.prompt)
                                    : undefined
                                }
                              />
                            )}

                            {turn.ui_blocks && turn.ui_blocks.length > 0 ? (
                              <div className="space-y-2.5">
                                {turn.ui_blocks.map((blk, idx) => {
                                  const rid = strVal(blk.resource_id);
                                  if (blk.type === "service_card") {
                                    const cardKey = `${turn.message_id}:svc:${idx}:${rid ?? idx}`;
                                    const completed = activeConvResults[cardKey];
                                    const formServiceId = activeConvForms[cardKey];
                                    return (
                                      <div key={cardKey} className="space-y-2.5">
                                        <AiExpandableServiceCard
                                          block={blk}
                                          hasCompletedBooking={Boolean(completed)}
                                          isFormOpen={Boolean(formServiceId)}
                                          onStartBooking={(sid) =>
                                            openInlineBookingForm(cardKey, sid)
                                          }
                                        />
                                        {formServiceId && !completed ? (
                                          <AiInlineBookingFormCard
                                            key={`form-${convKey}-${cardKey}`}
                                            cardKey={cardKey}
                                            serviceId={formServiceId}
                                            initialDeviceId={latestDetectedDeviceId}
                                            initialPrompt={turn.prompt}
                                            onCancel={() => closeInlineBookingForm(cardKey)}
                                            onSuccess={recordCompletedBooking}
                                          />
                                        ) : null}
                                        {completed ? (
                                          <AiInlineBookingResultCard result={completed} />
                                        ) : null}
                                      </div>
                                    );
                                  }

                                  if (blk.type === "product_card") {
                                    return (
                                      <AiExpandableProductCard
                                        key={`${turn.message_id}-prod-${idx}`}
                                        block={blk}
                                      />
                                    );
                                  }

                                  if (blk.type === "maintenance_action") {
                                    return (
                                      <AiMaintenanceActionCard
                                        key={`${turn.message_id}-mact-${idx}`}
                                        cardKey={`${turn.message_id}:mact:${idx}`}
                                        block={blk}
                                      />
                                    );
                                  }

                                  if (blk.type === "maintenance_plan") {
                                    return (
                                      <AiMaintenancePlanCard
                                        key={`${turn.message_id}-mplan-${idx}`}
                                        block={blk}
                                        onQuickPrompt={sendPrompt}
                                        disabled={sendMut.isPending || isBusy}
                                      />
                                    );
                                  }

                                  if (blk.type === "booking_card") {
                                    return (
                                      <AiExpandableBookingCard
                                        key={`${turn.message_id}-bk-${idx}`}
                                        block={blk}
                                      />
                                    );
                                  }

                                  if (blk.type === "order_card") {
                                    return (
                                      <AiExpandableOrderCard
                                        key={`${turn.message_id}-ord-${idx}`}
                                        block={blk}
                                      />
                                    );
                                  }

                                  if (blk.type === "quotation_card") {
                                    return (
                                      <AiQuotationCard
                                        key={`${turn.message_id}-qt-${idx}`}
                                        block={blk}
                                      />
                                    );
                                  }

                                  return (
                                    <AiSecondaryBlockCard
                                      key={`${turn.message_id}-blk-${idx}`}
                                      block={blk}
                                      onQuickPrompt={sendPrompt}
                                      onSelectStructured={sendStructuredSelection}
                                      disabled={sendMut.isPending || isBusy}
                                    />
                                  );
                                })}
                              </div>
                            ) : null}
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    ))}

                    {clarificationHint ? (
                      <MessageScrollerItem key="clarification-hint">
                        <Message align="start">
                          <MessageAvatar className="size-8 bg-primary/10 text-primary">
                            <Sparkles className="size-3.5" aria-hidden="true" />
                          </MessageAvatar>
                          <MessageContent className="max-w-xl">
                            <Bubble align="start" variant="outline">
                              <BubbleContent className="text-xs">
                                {clarificationHint}
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    ) : null}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          )}
        </CardContent>

        <Separator />

        <CardFooter className="flex-col items-stretch gap-2 pt-4">
          {pendingImage ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-secondary/60 px-2.5 py-1.5 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pendingImage.previewUrl}
                alt={pendingImage.name}
                className="h-10 w-10 rounded object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-foreground">
                {pendingImage.name}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Gỡ ảnh đính kèm"
                className="h-7 w-7"
                onClick={() => setPendingImage(null)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}

          <form onSubmit={handleSend} className="w-full">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleImageSelect}
            />
            <InputGroup className="bg-background">
              <InputGroupAddon align="inline-start">
                <InputGroupButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Đính kèm ảnh thiết bị"
                  disabled={sendMut.isPending || isBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
              <InputGroupTextarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Mô tả thiết bị, mã lỗi hoặc đính kèm ảnh để AI chẩn đoán..."
                disabled={sendMut.isPending || isBusy}
                className="min-h-10 py-2.5 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!sendMut.isPending && !isBusy && (draft.trim() || pendingImage)) {
                      handleSend(e);
                    }
                  }
                }}
              />
              <InputGroupAddon align="inline-end">
                {isBusy && messagesView?.active_run_id ? (
                  <InputGroupButton
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={cancelMut.isPending}
                    onClick={() => cancelMut.mutate()}
                  >
                    <Square className="size-3" aria-hidden="true" />
                    <span>Dừng</span>
                  </InputGroupButton>
                ) : (
                  <InputGroupButton
                    type="submit"
                    variant="default"
                    size="sm"
                    disabled={sendMut.isPending || isBusy || (!draft.trim() && !pendingImage)}
                  >
                    {sendMut.isPending ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <Send data-icon="inline-start" aria-hidden="true" />
                    )}
                    <span>Gửi</span>
                  </InputGroupButton>
                )}
              </InputGroupAddon>
            </InputGroup>
          </form>
        </CardFooter>
      </Card>
    </div>
  );
}
