"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  History,
  ImagePlus,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Stethoscope,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  customerClientApi,
  type AiConversationMessagesView,
  type AiConversationSummary,
  type AiTurnAttachment,
  type AiUiBlock,
} from "@/features/storefront/api/storefront.client";
import {
  getMediaReadUrl,
  normalizeMediaUrl,
  uploadMediaFile,
} from "@/shared/api/media-upload";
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
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { ErrorState } from "@/shared/ui/error-state";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/shared/ui/message-scroller";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";

const AI_POLL_INTERVAL_MS = 2_000;
const CONFIRM_SHORTCUT_RE =
  /^(ok|oke|okay|đồng ý|đặt luôn|đặt luôn đi|xác nhận|chốt)$/i;

interface PromptStarter {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  description: string;
  prompt: string;
}

const PROMPT_STARTERS: PromptStarter[] = [
  {
    icon: Stethoscope,
    label: "Chẩn đoán sự cố & mã lỗi",
    description: "Kiểm tra nguyên nhân máy lạnh kêu to, kém mát hoặc báo lỗi",
    prompt: "Máy lạnh kêu to và không mát",
  },
  {
    icon: Cpu,
    label: "Thiết bị trong gia đình",
    description: "Xem danh sách thiết bị đã lưu, bảo hành & lịch bảo dưỡng",
    prompt: "Liệt kê thiết bị trong nhà của tôi",
  },
  {
    icon: Wrench,
    label: "Tìm & đặt dịch vụ ngay",
    description: "So sánh đơn vị uy tín và đặt lịch trực tiếp trong hội thoại",
    prompt: "Tìm dịch vụ vệ sinh máy lạnh 1 HP",
  },
  {
    icon: PackageSearch,
    label: "Tra cứu linh kiện phù hợp",
    description: "Gợi ý linh kiện thay thế tương thích với model thiết bị",
    prompt: "Gợi ý linh kiện tụ điều hòa Daikin",
  },
];

function strVal(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0
      )
    : [];
}

const MAX_AI_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AI_IMAGES_PER_TURN = 3;
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface PendingAiImage {
  file: File;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
}

interface SendTurnPayload {
  text: string;
  messageId?: string;
  turn_type?: "text" | "selection" | "control";
  selection_kind?: string | null;
  selected_ref?: string | null;
  address_id?: string | null;
  images?: PendingAiImage[];
  uploadedAttachments?: AiTurnAttachment[];
  retryFailed?: boolean;
}

function buildSendPayloadSignature(payload: SendTurnPayload): string {
  const imgSig = (payload.images ?? [])
    .map((i) => `${i.name}:${i.mimeType}:${i.base64.length}:${i.base64.slice(0, 24)}`)
    .join("|");
  const attSig = (payload.uploadedAttachments ?? [])
    .map((a) => a.media_id ?? a.url)
    .join("|");
  return `${payload.text}::${imgSig}::${attSig}`;
}

interface OptimisticTurn {
  messageId: string;
  prompt: string;
  attachments: AiTurnAttachment[];
  status: "sending" | "failed";
  errorMessage?: string;
  retryPayload: SendTurnPayload;
}

interface StructuredSelectionPayload {
  message: string;
  selection_kind: string;
  selected_ref?: string | null;
  address_id?: string | null;
}

const LEGACY_AI_ENUM_LABELS: Record<string, string> = {
  WATER_PURIFIER: "Máy lọc nước",
  WASHING_MACHINE: "Máy giặt",
  FRIDGE: "Tủ lạnh",
  AC: "Máy lạnh",
  ACTIVE: "Đang hoạt động",
  INACTIVE: "Ngừng hoạt động",
  EXPIRED: "Đã hết hạn",
  VALID: "Còn hiệu lực",
  PRODUCT_MANUFACTURER: "Bảo hành nhà sản xuất",
  SERVICE_WARRANTY: "Bảo hành dịch vụ",
  MANUFACTURER: "Nhà sản xuất",
  PROVIDER: "Đơn vị dịch vụ",
  VERIFIED: "Đã xác minh",
  UNVERIFIED: "Chưa xác minh",
  NO_FEE: "Miễn phí khảo sát",
  CREDIT_FULL: "Khấu trừ 100% khi thi công",
  WAIVED_ON_PROCEED: "Miễn phí khi đồng ý thi công",
  NON_CREDITABLE: "Không khấu trừ vào chi phí thi công",
};

function humanizeLegacyEnums(raw: string): string {
  const withLabels = raw.replace(
    /\b(WATER_PURIFIER|WASHING_MACHINE|FRIDGE|AC|ACTIVE|INACTIVE|EXPIRED|VALID|PRODUCT_MANUFACTURER|SERVICE_WARRANTY|MANUFACTURER|PROVIDER|VERIFIED|UNVERIFIED|NO_FEE|CREDIT_FULL|WAIVED_ON_PROCEED|NON_CREDITABLE)\b/g,
    (match) => LEGACY_AI_ENUM_LABELS[match] ?? match
  );
  // Format raw ISO-8601 UTC timestamps into readable Vietnam local time (dd/MM/yyyy HH:mm).
  return withLabels.replace(
    /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})\b/g,
    (iso) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d);
    }
  );
}

const STRUCTURED_DATA_CARD_TYPES = new Set([
  "service_card",
  "product_card",
  "warranty_card",
  "maintenance_card",
  "booking_card",
  "order_card",
  "quotation_card",
  "diagnostic_card",
  "maintenance_plan",
]);

function extractConciseLead(
  rawText: string,
  blocks?: AiUiBlock[]
): { lead: string; hasExtraDetail: boolean } {
  const normalized = humanizeLegacyEnums(rawText).trim();
  const hasRichCards = Boolean(
    blocks?.some((b) => STRUCTURED_DATA_CARD_TYPES.has(b.type))
  );
  if (!hasRichCards) {
    return { lead: normalized, hasExtraDetail: false };
  }
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  // Keep only the opening 1–2 concise narrative paragraphs (drop raw bullet dumps,
  // page counters, and redundant "mở thẻ bên dưới" footers because cards render directly below).
  const leadParagraphs: string[] = [];
  for (const para of paragraphs) {
    const isBulletDump =
      para.includes("\n• ") ||
      para.startsWith("• ") ||
      para.startsWith("- ") ||
      /^Trang\s+\d+\/\d+\.?$/i.test(para) ||
      /^(Dịch vụ|Đơn hàng|Chi tiết đơn hàng|Lịch hẹn|Báo giá|Hồ sơ bảo hành|Lịch bảo dưỡng|Sản phẩm|Thiết bị|Đánh giá sơ bộ thiết bị)/i.test(
        para
      ) ||
      /^Bạn có thể mở thẻ bên dưới/i.test(para);
    if (isBulletDump) {
      if (leadParagraphs.length > 0) break;
      continue;
    }
    leadParagraphs.push(para);
    if (leadParagraphs.length >= 2) break;
  }
  if (leadParagraphs.length === 0) {
    const hasHazard = blocks?.some(
      (b) => b.type === "diagnostic_card" && b.safety_status === "hazard"
    );
    const fallback = hasHazard
      ? "Cảnh báo an toàn: vui lòng thực hiện ngay các bước bảo vệ bên dưới trước khi tiếp tục."
      : "Dưới đây là thông tin chi tiết được truy xuất từ hệ thống HomeCare:";
    return { lead: fallback, hasExtraDetail: normalized.length > 80 };
  }
  const lead = leadParagraphs.join("\n\n");
  return {
    lead,
    hasExtraDetail: normalized.length > lead.length + 40,
  };
}

function ScannableAiReply({
  text,
  leadText,
  blocks,
  defaultCollapsed = false,
}: {
  text: string;
  leadText?: string | null;
  blocks?: AiUiBlock[];
  defaultCollapsed?: boolean;
}) {
  const [showRawText, setShowRawText] = React.useState(false);
  const { lead, hasExtraDetail } = React.useMemo(() => {
    const serverLead = leadText?.trim();
    if (serverLead) {
      const hasRichCards = Boolean(
        blocks?.some((b) => STRUCTURED_DATA_CARD_TYPES.has(b.type))
      );
      return {
        lead: serverLead,
        hasExtraDetail: hasRichCards && text.trim().length > serverLead.length + 40,
      };
    }
    return extractConciseLead(text, blocks);
  }, [leadText, text, blocks]);

  if (!hasExtraDetail || showRawText) {
    return (
      <div className="space-y-1.5">
        <FormattedAiReply
          text={text}
          defaultCollapsed={!showRawText && defaultCollapsed}
        />
        {hasExtraDetail ? (
          <button
            type="button"
            onClick={() => setShowRawText(false)}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Thu gọn về dạng thẻ
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <FormattedAiReply text={lead} defaultCollapsed={false} />
      <button
        type="button"
        onClick={() => setShowRawText(true)}
        className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
      >
        Xem chi tiết dạng văn bản
      </button>
    </div>
  );
}

function FormattedAiReply({
  text,
  defaultCollapsed = false,
}: {
  text: string;
  defaultCollapsed?: boolean;
}) {
  const normalized = humanizeLegacyEnums(text);
  const lineCount = normalized.split("\n").length;
  const isLong = normalized.length > 700 || lineCount > 12;
  const [expanded, setExpanded] = React.useState(!defaultCollapsed);
  const paragraphs = normalized.split(/\n{2,}/);
  const isCollapsed = isLong && !expanded;

  return (
    <div className="space-y-2">
      <div
        className={`relative space-y-3 text-[15px] leading-7 text-foreground ${
          isCollapsed ? "max-h-72 overflow-hidden" : ""
        }`}
      >
        {paragraphs.map((para, pIdx) => {
          const lines = para.split("\n").filter((l) => l.trim().length > 0);
          if (lines.length === 0) return null;
          const bulletLines = lines.filter((l) => /^\s*[•\-*]\s+/.test(l));
          if (bulletLines.length === lines.length) {
            return (
              <ul key={pIdx} className="space-y-1.5 pl-4 text-foreground/95">
                {lines.map((line, lIdx) => (
                  <li
                    key={lIdx}
                    className="list-disc marker:text-muted-foreground/70"
                  >
                    {line.replace(/^\s*[•\-*]\s+/, "")}
                  </li>
                ))}
              </ul>
            );
          }
          if (bulletLines.length > 0) {
            const [first, ...rest] = lines;
            return (
              <div key={pIdx} className="space-y-1.5">
                {first && !/^\s*[•\-*]\s+/.test(first) ? (
                  <p className="font-semibold text-foreground">{first}</p>
                ) : null}
                <ul className="space-y-1.5 pl-4 text-foreground/95">
                  {(first && /^\s*[•\-*]\s+/.test(first) ? lines : rest).map(
                    (line, lIdx) =>
                      /^\s*[•\-*]\s+/.test(line) ? (
                        <li
                          key={lIdx}
                          className="list-disc marker:text-muted-foreground/70"
                        >
                          {line.replace(/^\s*[•\-*]\s+/, "")}
                        </li>
                      ) : (
                        <p
                          key={lIdx}
                          className="-ml-4 pt-1 text-sm text-muted-foreground"
                        >
                          {line}
                        </p>
                      )
                  )}
                </ul>
              </div>
            );
          }
          return (
            <p key={pIdx} className="whitespace-pre-wrap">
              {para}
            </p>
          );
        })}
        {isCollapsed ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-background via-background/85 to-transparent" />
        ) : null}
      </div>
      {isLong ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
        >
          {expanded ? "Thu gọn" : "Mở rộng toàn bộ"}
        </button>
      ) : null}
    </div>
  );
}

function AiAttachmentThumb({
  att,
  index,
}: {
  att: AiTurnAttachment;
  index: number;
}) {
  const isLocalPreview = att.url.startsWith("data:") || att.url.startsWith("blob:");
  const { data: signedUrl } = useQuery({
    queryKey: ["media-read-url", att.media_id],
    queryFn: () => getMediaReadUrl(att.media_id!),
    enabled: Boolean(att.media_id && !isLocalPreview),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  const href = isLocalPreview
    ? att.url
    : signedUrl || (att.url.endsWith("/read-url") ? "" : normalizeMediaUrl(att.url));
  if (!href) {
    return (
      <div className="flex size-28 items-center justify-center rounded-xl border border-border/80 bg-muted/40 text-xs text-muted-foreground">
        Đang tải ảnh…
      </div>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="block overflow-hidden rounded-xl border border-border/80 bg-muted/40 shadow-2xs"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={href}
        alt={att.name || `Ảnh đính kèm ${index + 1}`}
        className="size-28 object-cover transition-transform hover:scale-105"
      />
    </a>
  );
}

function ExpandableUserBubble({
  text,
  attachments,
}: {
  text: string;
  attachments?: AiTurnAttachment[];
}) {
  const isLong = text.length > 320 || text.split("\n").length > 6;
  const [expanded, setExpanded] = React.useState(false);
  return (
    <div className="flex max-w-[85%] flex-col items-end gap-2 sm:max-w-[75%]">
      {attachments && attachments.length > 0 ? (
        <div className="flex flex-wrap justify-end gap-2">
          {attachments.map((att, idx) => (
            <AiAttachmentThumb
              key={`${att.media_id ?? att.url}-${idx}`}
              att={att}
              index={idx}
            />
          ))}
        </div>
      ) : null}
      <div className="rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground shadow-2xs">
        <p
          className={`whitespace-pre-wrap ${
            isLong && !expanded ? "line-clamp-5" : ""
          }`}
        >
          {text}
        </p>
        {isLong ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1.5 text-xs font-medium text-primary-foreground/90 underline underline-offset-2 hover:text-primary-foreground"
          >
            {expanded ? "Thu gọn" : "Xem thêm"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CopyReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="h-7 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted/70 hover:text-foreground"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        toast.success("Đã sao chép nội dung trả lời");
        window.setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? (
        <Check className="size-3.5 text-primary" aria-hidden="true" />
      ) : (
        <Copy className="size-3.5" aria-hidden="true" />
      )}
      <span>{copied ? "Đã chép" : "Sao chép"}</span>
    </Button>
  );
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
      <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-surface px-3.5 py-2.5 transition-colors hover:border-primary/40 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Cpu className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {title}
            </p>
            {subtitle ? (
              <p className="truncate text-xs text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          className="h-9 w-full shrink-0 rounded-lg px-3 text-xs sm:h-8 sm:w-auto"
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
      <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-surface px-3.5 py-2.5 transition-colors hover:border-primary/40 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MapPin className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {title}
            </p>
            {subtitle ? (
              <p className="truncate text-xs text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !addressId}
          className="h-9 w-full shrink-0 rounded-lg px-3 text-xs sm:h-8 sm:w-auto"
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
        className={`space-y-3.5 rounded-2xl border p-4 text-sm ${
          isHazard
            ? "border-destructive/50 border-l-4 border-l-destructive bg-destructive/5"
            : "border-border/80 bg-surface shadow-xs"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            {isHazard ? (
              <AlertTriangle
                className="size-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
            ) : (
              <Stethoscope
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            )}
            <span>{title}</span>
          </p>
          <Badge
            variant={isHazard ? "destructive" : "secondary"}
            className="rounded-full px-2.5 text-[11px]"
          >
            {isHazard ? "Cảnh báo nguy hiểm" : "Đánh giá sơ bộ"}
          </Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {observations.length > 0 ? (
            <div className="space-y-1.5 rounded-xl border border-border/60 bg-background/70 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Triệu chứng ghi nhận
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/90">
                {observations.map((obs, i) => (
                  <li key={i}>{obs}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {causes.length > 0 ? (
            <div className="space-y-1.5 rounded-xl border border-border/60 bg-background/70 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Nguyên nhân giả định
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/90">
                {causes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {nextStep || missing.length > 0 ? (
            <div
              className={`space-y-1.5 rounded-xl border p-3 ${
                isHazard
                  ? "border-destructive/40 bg-destructive/10"
                  : "border-primary/20 bg-primary/5"
              }`}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wide ${
                  isHazard ? "text-destructive" : "text-primary"
                }`}
              >
                Khuyến nghị xử lý
              </p>
              {nextStep ? (
                <p
                  className={`text-xs font-medium leading-relaxed ${
                    isHazard ? "text-destructive" : "text-foreground"
                  }`}
                >
                  {nextStep}
                </p>
              ) : null}
              {missing.length > 0 ? (
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {missing.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        {rawSources.length > 0 ? (
          <div className="space-y-2 border-t border-border/60 pt-3">
            <p className="text-xs font-semibold text-muted-foreground">
              Nguồn tham khảo ({rawSources.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {rawSources.map((src, i) => {
                const pub = strVal(src.publisher);
                const model = strVal(src.applicable_models);
                const excerpt = strVal(src.excerpt);
                return (
                  <a
                    key={i}
                    href={String(src.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col gap-1 rounded-xl border border-border/70 bg-background/80 p-2.5 text-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 font-medium text-foreground group-hover:text-primary">
                        {strVal(src.title) || String(src.url)}
                      </span>
                      <ExternalLink
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    {pub || model ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        {pub ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-medium">
                            {pub}
                          </span>
                        ) : null}
                        {model ? <span>Model: {model}</span> : null}
                      </div>
                    ) : null}
                    {excerpt ? (
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {excerpt}
                      </p>
                    ) : null}
                  </a>
                );
              })}
            </div>
          </div>
        ) : null}

        {!isHazard ? (
          <div className="pt-1">
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={disabled}
              className="h-8 rounded-lg px-3.5 text-xs"
              onClick={() =>
                onQuickPrompt(
                  "Tìm dịch vụ sửa chữa phù hợp với tình trạng vừa chẩn đoán"
                )
              }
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
    const displayTitle = humanizeLegacyEnums(title);
    const displaySubtitle = subtitle ? humanizeLegacyEnums(subtitle) : null;
    const displayStatus = status ? humanizeLegacyEnums(status) : null;
    const isExpired = Boolean(
      displayStatus && /hết hạn|expired/i.test(displayStatus)
    );
    const isActive = Boolean(
      displayStatus && /hoạt động|hiệu lực|active|valid/i.test(displayStatus)
    );
    return (
      <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-surface px-3.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
              isExpired
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-primary/10 text-primary"
            }`}
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {displayTitle}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {[displaySubtitle, dueOrEnd ? `Hạn: ${dueOrEnd}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          {displayStatus ? (
            <Badge
              variant={
                isExpired ? "destructive" : isActive ? "default" : "outline"
              }
              className="rounded-full px-2.5 text-[11px]"
            >
              {displayStatus}
            </Badge>
          ) : null}
          {block.type === "maintenance_card" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              className="h-9 rounded-lg px-3 text-xs sm:h-8"
              onClick={() =>
                onQuickPrompt(`Tìm dịch vụ bảo dưỡng cho ${displayTitle}`)
              }
            >
              Đặt dịch vụ
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (block.type === "quick_replies") {
    const items = strArray(block.items);
    if (items.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="text-[11px] font-medium text-muted-foreground">
          {title || "Bước tiếp theo"}:
        </span>
        {items.map((label, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onQuickPrompt(label)}
            className="rounded-full border border-border/80 bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:-translate-y-px hover:border-primary/60 hover:bg-primary/5 hover:text-primary disabled:pointer-events-none disabled:opacity-50"
          >
            {label}
          </button>
        ))}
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
  statusLabel,
  errorText,
  onRetry,
}: {
  status: "QUEUED" | "RUNNING" | "STREAMING" | "FAILED" | "CANCELLED" | "TIMED_OUT";
  statusLabel?: string | null;
  errorText?: string | null;
  onRetry?: () => void;
}) {
  const isWorking =
    status === "QUEUED" || status === "RUNNING" || status === "STREAMING";
  const isRetriable =
    status === "FAILED" || status === "TIMED_OUT" || status === "CANCELLED";
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${
        status === "FAILED" || status === "TIMED_OUT"
          ? "border-destructive/40 bg-destructive/5 text-destructive"
          : "border-border/70 bg-muted/40 text-muted-foreground"
      }`}
    >
      {isWorking ? <Spinner className="size-4 text-primary" /> : null}
      <span>
        {status === "FAILED"
          ? errorText?.trim() ||
            "Trợ lý gặp lỗi khi xử lý lượt này. Bạn có thể thử gửi lại."
          : status === "TIMED_OUT"
            ? errorText?.trim() ||
              "Lượt xử lý đã quá thời gian chờ. Bạn có thể thử gửi lại."
            : status === "CANCELLED"
              ? "Lượt xử lý đã bị hủy."
              : statusLabel || "Trợ lý đang phân tích yêu cầu..."}
      </span>
      {isRetriable && onRetry ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 gap-1.5 rounded-lg px-2.5 text-xs"
          onClick={onRetry}
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          Gửi lại
        </Button>
      ) : null}
    </div>
  );
}

function sortAiConversations(
  items: AiConversationSummary[]
): AiConversationSummary[] {
  return [...items].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    const aTime = a.updated_at || a.created_at || a.createdAt || "";
    const bTime = b.updated_at || b.created_at || b.createdAt || "";
    return bTime.localeCompare(aTime);
  });
}

function pickDefaultConversationId(
  items: AiConversationSummary[]
): string | null {
  const running = items.find((c) => Boolean(c.busy) || Boolean(c.active_run_id));
  return running?.id ?? items[0]?.id ?? null;
}

function AiChatLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Đang tải cuộc trò chuyện"
      data-testid="ai-chat-skeleton"
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 overflow-hidden px-4 py-6 sm:px-6 sm:py-8"
    >
      <div className="flex justify-end">
        <Skeleton className="h-11 w-2/3 max-w-md rounded-2xl" />
      </div>
      <div className="flex items-start gap-3 sm:gap-4">
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2.5 pt-1">
          <Skeleton className="h-4 w-5/6 rounded-md" />
          <Skeleton className="h-4 w-3/4 rounded-md" />
          <Skeleton className="h-4 w-1/2 rounded-md" />
          <Skeleton className="mt-3 h-24 w-full rounded-2xl" />
        </div>
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-1/2 max-w-xs rounded-2xl" />
      </div>
      <div className="flex items-start gap-3 sm:gap-4">
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2.5 pt-1">
          <Skeleton className="h-4 w-4/5 rounded-md" />
          <Skeleton className="h-4 w-2/3 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function CustomerAiView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [isDraftNew, setIsDraftNew] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState("");
  const [deleteTarget, setDeleteTarget] =
    React.useState<AiConversationSummary | null>(null);
  const [pendingConvIds, setPendingConvIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [pendingImages, setPendingImages] = React.useState<PendingAiImage[]>(
    []
  );
  const [optimisticTurn, setOptimisticTurn] =
    React.useState<OptimisticTurn | null>(null);

  const addPendingConvId = React.useCallback((id: string) => {
    setPendingConvIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const removePendingConvId = React.useCallback((id: string) => {
    setPendingConvIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  React.useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(searchQuery.trim()),
      250
    );
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const bottomAnchorRef = React.useRef<HTMLDivElement | null>(null);
  const draftsByConvRef = React.useRef<
    Record<string, { draft: string; images: PendingAiImage[] }>
  >({});
  const prevActiveIdRef = React.useRef<string | null>(null);
  const hasAutoResumedRef = React.useRef(false);
  const isDraftNewRef = React.useRef(false);
  const activeIdRef = React.useRef<string | null>(null);
  const deletedConvIdRef = React.useRef<string | null>(null);
  const pendingDraftRef = React.useRef<{
    signature: string;
    messageId: string;
    uploadedAttachments?: AiTurnAttachment[];
  } | null>(null);

  // Inline form state scoped by conversationId -> cardKey -> serviceId
  const [openFormsByConv, setOpenFormsByConv] = React.useState<
    Record<string, Record<string, string>>
  >({});
  // Completed read-only results scoped by conversationId -> cardKey -> InChatBookingResult
  const [resultsByConv, setResultsByConv] = React.useState<
    Record<string, Record<string, InChatBookingResult>>
  >({});
  const [clarificationHint, setClarificationHint] = React.useState<
    string | null
  >(null);
  const [streamProgress, setStreamProgress] = React.useState<{
    runId: string;
    statusLabel: string | null;
    deltaText: string;
  } | null>(null);

  const startNewDraftConversation = React.useCallback(() => {
    hasAutoResumedRef.current = true;
    setIsDraftNew(true);
    setSelectedId(null);
    setSearchQuery("");
    setDebouncedSearch("");
    setMobileDrawerOpen(false);
    setClarificationHint(null);
    setStreamProgress(null);
    setOptimisticTurn(null);
    pendingDraftRef.current = null;
  }, []);

  const {
    data: conversations = [],
    isLoading: convLoading,
    isError: convError,
    refetch: refetchConvs,
    isFetching: convFetching,
  } = useQuery({
    queryKey: ["customer-ai-conversations", debouncedSearch],
    queryFn: async () => {
      const list = await customerClientApi.listAiConversations(
        debouncedSearch || undefined
      );
      if (!debouncedSearch && !hasAutoResumedRef.current) {
        hasAutoResumedRef.current = true;
        if (!isDraftNewRef.current) {
          const defId = pickDefaultConversationId(list);
          if (defId) {
            setSelectedId((cur) => cur ?? defId);
          }
        }
      }
      return list;
    },
    placeholderData: (prev) => prev,
  });

  const isInitialBoot =
    !isDraftNew &&
    selectedId === null &&
    !debouncedSearch &&
    convLoading &&
    conversations.length === 0;
  // Once latched into selectedId, searching, pinning, or busy completion will never hijack activeId.
  const activeId = isDraftNew ? null : selectedId;
  const activeConversation = conversations.find((c) => c.id === activeId);

  React.useEffect(() => {
    isDraftNewRef.current = isDraftNew;
    activeIdRef.current = activeId;
  }, [isDraftNew, activeId]);

  // Isolate draft text and attached images per conversation when switching threads.
  React.useEffect(() => {
    const prevKey = prevActiveIdRef.current ?? "__new__";
    const nextKey = activeId ?? "__new__";
    if (prevKey === nextKey) return;
    if (deletedConvIdRef.current && prevKey === deletedConvIdRef.current) {
      deletedConvIdRef.current = null;
    } else {
      draftsByConvRef.current[prevKey] = {
        draft,
        images: pendingImages,
      };
    }
    const restored = draftsByConvRef.current[nextKey];
    setDraft(restored?.draft ?? "");
    setPendingImages(restored?.images ?? []);
    setOptimisticTurn(null);
    setStreamProgress(null);
    pendingDraftRef.current = null;
    prevActiveIdRef.current = activeId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // Force scroll to latest message whenever user sends a new turn or opens an inline form.
  const optimisticMessageId = optimisticTurn?.messageId ?? null;
  const openFormsCount = Object.keys(
    openFormsByConv[activeId ?? "__draft__"] ?? {}
  ).length;
  React.useEffect(() => {
    if (!optimisticMessageId && openFormsCount === 0) return;
    requestAnimationFrame(() => {
      bottomAnchorRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "end",
      });
    });
  }, [optimisticMessageId, openFormsCount]);

  const {
    data: messagesView,
    isLoading: msgLoading,
    isError: msgError,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ["customer-ai-messages", activeId],
    queryFn: () => customerClientApi.listAiMessages(activeId!),
    enabled: Boolean(activeId),
    refetchInterval: (query) =>
      query.state.data?.busy ? AI_POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
  });

  const turns = React.useMemo(
    () => messagesView?.items ?? [],
    [messagesView?.items]
  );
  const isBusy = Boolean(messagesView?.busy) && !msgError;
  const activeRunId = messagesView?.active_run_id ?? null;

  // Real-time SSE streaming from /api/gateway/ai/conversations/{id}/runs/{run_id}/stream
  React.useEffect(() => {
    if (!activeId || !activeRunId || !isBusy) {
      return;
    }
    const convId = activeId;
    const runId = activeRunId;
    const controller = new AbortController();
    let cancelled = false;

    async function consumeSse() {
      try {
        setStreamProgress({ runId, statusLabel: null, deltaText: "" });
        const res = await fetch(
          `/api/gateway/ai/conversations/${convId}/runs/${runId}/stream`,
          {
            method: "GET",
            headers: { Accept: "text/event-stream" },
            cache: "no-store",
            signal: controller.signal,
          }
        );
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(":")) continue;
            let eventName = "message";
            const dataLines: string[] = [];
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0) continue;
            const rawData = dataLines.join("\n");
            let parsed: Record<string, unknown> | null = null;
            try {
              parsed = JSON.parse(rawData) as Record<string, unknown>;
            } catch {
              parsed = null;
            }
            if (!parsed || cancelled) continue;

            if (eventName === "status") {
              const label = typeof parsed.label === "string" ? parsed.label : null;
              if (label) {
                setStreamProgress((prev) =>
                  prev && prev.runId === runId
                    ? { ...prev, statusLabel: label }
                    : { runId, statusLabel: label, deltaText: "" }
                );
              }
            } else if (eventName === "delta") {
              const chunk = typeof parsed.text === "string" ? parsed.text : "";
              if (chunk) {
                setStreamProgress((prev) =>
                  prev && prev.runId === runId
                    ? { ...prev, deltaText: prev.deltaText + chunk }
                    : { runId, statusLabel: null, deltaText: chunk }
                );
              }
            } else if (
              eventName === "done" ||
              eventName === "error" ||
              eventName === "cancelled"
            ) {
              void queryClient.invalidateQueries({
                queryKey: ["customer-ai-messages", convId],
              });
              return;
            }
          }
        }
      } catch {
        // Fallback polling continues cleanly if SSE disconnects or is unavailable
      }
    }

    void consumeSse();
    return () => {
      cancelled = true;
      controller.abort();
      setStreamProgress(null);
    };
  }, [activeId, activeRunId, isBusy, queryClient]);

  const activeStreamProgress =
    isBusy && activeRunId && streamProgress?.runId === activeRunId
      ? streamProgress
      : null;

  // Auto-grow composer textarea up to 240px (like ChatGPT / Claude)
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [draft]);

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
      const devices = blocks.filter(
        (b) => b.type === "device_choice" && strVal(b.resource_id)
      );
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

  const updateConvMut = useMutation({
    mutationFn: (vars: {
      id: string;
      title?: string | null;
      pinned?: boolean;
    }) =>
      customerClientApi.updateAiConversation(vars.id, {
        ...(vars.title !== undefined ? { title: vars.title } : {}),
        ...(vars.pinned !== undefined ? { pinned: vars.pinned } : {}),
      }),
    onMutate: async (vars) => {
      addPendingConvId(vars.id);
      if (vars.title !== undefined) {
        setRenamingId(null);
        setRenameDraft("");
      }
      await queryClient.cancelQueries({
        queryKey: ["customer-ai-conversations"],
      });
      const previous = queryClient.getQueriesData<AiConversationSummary[]>({
        queryKey: ["customer-ai-conversations"],
      });
      const nowIso = new Date().toISOString();
      queryClient.setQueriesData<AiConversationSummary[]>(
        { queryKey: ["customer-ai-conversations"] },
        (old) => {
          if (!old) return old;
          const mapped = old.map((c) =>
            c.id === vars.id
              ? {
                  ...c,
                  ...(vars.title !== undefined ? { title: vars.title } : {}),
                  ...(vars.pinned !== undefined ? { pinned: vars.pinned } : {}),
                  updated_at: nowIso,
                }
              : c
          );
          return vars.pinned !== undefined ? sortAiConversations(mapped) : mapped;
        }
      );
      return { previous };
    },
    onSuccess: (updated, vars) => {
      queryClient.setQueriesData<AiConversationSummary[]>(
        { queryKey: ["customer-ai-conversations"] },
        (old) => {
          if (!old || !updated) return old;
          const mapped = old.map((c) => (c.id === vars.id ? { ...c, ...updated } : c));
          return vars.pinned !== undefined ? sortAiConversations(mapped) : mapped;
        }
      );
      if (vars.title !== undefined) {
        toast.success("Đã đổi tên cuộc trò chuyện");
      } else if (vars.pinned !== undefined) {
        toast.success(
          vars.pinned ? "Đã ghim cuộc trò chuyện" : "Đã bỏ ghim cuộc trò chuyện"
        );
      }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast.error("Không thể cập nhật cuộc trò chuyện");
    },
    onSettled: (_data, _err, vars) => {
      removePendingConvId(vars.id);
      void queryClient.invalidateQueries({
        queryKey: ["customer-ai-conversations"],
      });
    },
  });

  const deleteConvMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteAiConversation(id),
    onMutate: async (deletedId) => {
      addPendingConvId(deletedId);
      setDeleteTarget(null);
      if (renamingId === deletedId) {
        setRenamingId(null);
        setRenameDraft("");
      }
      await queryClient.cancelQueries({
        queryKey: ["customer-ai-conversations"],
      });
      await queryClient.cancelQueries({
        queryKey: ["customer-ai-messages", deletedId],
      });
      const previous = queryClient.getQueriesData<AiConversationSummary[]>({
        queryKey: ["customer-ai-conversations"],
      });
      const prevSelectedId = selectedId;
      const prevIsDraftNew = isDraftNew;
      const wasActive = activeId === deletedId || selectedId === deletedId;
      const previousDraft = wasActive
        ? { draft, images: pendingImages }
        : draftsByConvRef.current[deletedId];

      queryClient.setQueriesData<AiConversationSummary[]>(
        { queryKey: ["customer-ai-conversations"] },
        (old) => (old ? old.filter((c) => c.id !== deletedId) : old)
      );
      const remainingAfterDelete =
        queryClient.getQueryData<AiConversationSummary[]>([
          "customer-ai-conversations",
          debouncedSearch,
        ]) ??
        queryClient.getQueryData<AiConversationSummary[]>([
          "customer-ai-conversations",
          "",
        ]) ??
        [];
      queryClient.removeQueries({
        queryKey: ["customer-ai-messages", deletedId],
        exact: true,
      });
      delete draftsByConvRef.current[deletedId];

      let switchedToId: string | null = null;
      let switchedToDraft = false;
      if (wasActive) {
        deletedConvIdRef.current = deletedId;
        setStreamProgress(null);
        setOptimisticTurn(null);
        setClarificationHint(null);
        pendingDraftRef.current = null;
        const nextId = pickDefaultConversationId(remainingAfterDelete);
        if (nextId) {
          switchedToId = nextId;
          setIsDraftNew(false);
          setSelectedId(nextId);
        } else {
          switchedToDraft = true;
          setIsDraftNew(true);
          setSelectedId(null);
        }
      }
      return {
        previous,
        previousDraft,
        prevSelectedId,
        prevIsDraftNew,
        wasActive,
        switchedToId,
        switchedToDraft,
      };
    },
    onSuccess: () => {
      toast.success("Đã xóa cuộc trò chuyện");
    },
    onError: (_err, deletedId, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      if (ctx?.previousDraft) {
        draftsByConvRef.current[deletedId] = ctx.previousDraft;
      }
      if (ctx?.wasActive) {
        const stillOnSwitchTarget = ctx.switchedToDraft
          ? isDraftNewRef.current
          : activeIdRef.current === ctx.switchedToId;
        if (stillOnSwitchTarget) {
          setSelectedId(ctx.prevSelectedId);
          setIsDraftNew(ctx.prevIsDraftNew);
        }
      }
      toast.error("Không thể xóa cuộc trò chuyện");
    },
    onSettled: (_data, _err, deletedId) => {
      removePendingConvId(deletedId);
      void queryClient.invalidateQueries({
        queryKey: ["customer-ai-conversations"],
      });
    },
  });

  const sendMut = useMutation({
    onMutate: (payload: SendTurnPayload) => {
      const signature = buildSendPayloadSignature(payload);
      const messageId =
        payload.messageId ??
        (pendingDraftRef.current &&
        pendingDraftRef.current.signature === signature
          ? pendingDraftRef.current.messageId
          : crypto.randomUUID());
      const reusedUploaded =
        payload.uploadedAttachments ??
        (pendingDraftRef.current?.messageId === messageId
          ? pendingDraftRef.current.uploadedAttachments
          : undefined);
      pendingDraftRef.current = {
        signature,
        messageId,
        uploadedAttachments: reusedUploaded,
      };
      const previewAttachments: AiTurnAttachment[] =
        reusedUploaded && reusedUploaded.length > 0
          ? reusedUploaded
          : (payload.images ?? [])
              .slice(0, MAX_AI_IMAGES_PER_TURN)
              .map((img) => ({
                url: img.previewUrl,
                name: img.name,
                mime_type: img.mimeType,
              }));
      // In-place retry of an existing failed/cancelled/timed-out turn:
      // do NOT append a duplicate optimistic user bubble; clear the old error banner in-place.
      if (payload.retryFailed && payload.messageId && activeId) {
        setClarificationHint(null);
        queryClient.setQueryData<AiConversationMessagesView>(
          ["customer-ai-messages", activeId],
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              busy: true,
              items: prev.items.map((t) =>
                t.message_id === payload.messageId
                  ? {
                      ...t,
                      status: "QUEUED",
                      reply: null,
                      ui_blocks: [],
                      completed_at: null,
                    }
                  : t
              ),
            };
          }
        );
        return;
      }

      // Optimistic UI: clear composer immediately and render user bubble + assistant loader.
      setDraft("");
      setPendingImages([]);
      setClarificationHint(null);
      setOptimisticTurn({
        messageId,
        prompt: payload.text,
        attachments: previewAttachments,
        status: "sending",
        retryPayload: {
          ...payload,
          messageId,
          uploadedAttachments: reusedUploaded,
        },
      });
    },
    mutationFn: async (payload: SendTurnPayload) => {
      let convId = activeId;
      let expectedVersion = messagesView?.version ?? 0;

      if (!convId) {
        const created = await customerClientApi.createAiConversation();
        convId = created.id;
        expectedVersion = 0;
        prevActiveIdRef.current = convId;
        hasAutoResumedRef.current = true;
        setIsDraftNew(false);
        setSelectedId(convId);
        setSearchQuery("");
        setDebouncedSearch("");
        queryClient.setQueryData<AiConversationSummary[]>(
          ["customer-ai-conversations", ""],
          (old) => {
            const list = old ?? [];
            if (list.some((c) => c.id === created.id)) return list;
            return sortAiConversations([
              { ...created, preview: payload.text.slice(0, 80), busy: true },
              ...list,
            ]);
          }
        );
        void queryClient.invalidateQueries({
          queryKey: ["customer-ai-conversations"],
        });
      }

      const signature = buildSendPayloadSignature(payload);
      const messageId =
        payload.messageId ??
        (pendingDraftRef.current &&
        pendingDraftRef.current.signature === signature
          ? pendingDraftRef.current.messageId
          : crypto.randomUUID());
      const existingUploaded =
        payload.uploadedAttachments ??
        (pendingDraftRef.current?.messageId === messageId
          ? pendingDraftRef.current.uploadedAttachments
          : undefined);

      const selectedImages = (payload.images ?? []).slice(
        0,
        MAX_AI_IMAGES_PER_TURN
      );
      const uploadedAttachments: AiTurnAttachment[] =
        existingUploaded && existingUploaded.length > 0
          ? existingUploaded
          : [];

      if (uploadedAttachments.length === 0 && selectedImages.length > 0) {
        for (const img of selectedImages) {
          try {
            const uploaded = await uploadMediaFile({
              purpose: "PRIVATE_IMAGE",
              scope: "personal",
              file: img.file,
            });
            const mediaUrl = uploaded.mediaId
              ? `/api/v1/media/${uploaded.mediaId}/read-url`
              : null;
            if (mediaUrl) {
              uploadedAttachments.push({
                url: mediaUrl,
                media_id: uploaded.mediaId ?? null,
                name: img.name,
                mime_type: img.mimeType,
              });
            }
          } catch {
            // Non-fatal: still send first image base64 fallback for vision diagnosis
          }
        }
        if (uploadedAttachments.length > 0) {
          pendingDraftRef.current = {
            signature,
            messageId,
            uploadedAttachments,
          };
          setOptimisticTurn((prev) =>
            prev && prev.messageId === messageId
              ? {
                  ...prev,
                  attachments: uploadedAttachments,
                  retryPayload: {
                    ...prev.retryPayload,
                    messageId,
                    uploadedAttachments,
                  },
                }
              : prev
          );
        }
      }

      const primaryImage =
        uploadedAttachments.length === 0 ? (selectedImages[0] ?? null) : null;

      const run = await customerClientApi.createAiRun(convId, {
        message_id: messageId,
        expected_version: expectedVersion,
        message: payload.text,
        retry_failed: payload.retryFailed ? true : undefined,
        turn_type: payload.turn_type ?? "text",
        selection_kind: payload.selection_kind ?? undefined,
        selected_ref: payload.selected_ref ?? undefined,
        address_id: payload.address_id ?? undefined,
        image_base64: primaryImage?.base64 ?? undefined,
        image_mime_type: primaryImage?.mimeType ?? undefined,
        attachments:
          uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
      });

      return {
        convId,
        run,
        messageId,
        prompt: payload.text,
        attachments: uploadedAttachments,
      };
    },
    onSuccess: ({ convId, run, messageId, prompt, attachments }) => {
      pendingDraftRef.current = null;
      // Seed cache immediately with server turn so chat never flickers back to Welcome or blanks out.
      queryClient.setQueryData<AiConversationMessagesView>(
        ["customer-ai-messages", convId],
        (prev) => {
          const existing = prev?.items ?? [];
          const isActive =
            run.status === "QUEUED" ||
            run.status === "RUNNING" ||
            run.status === "STREAMING";
          if (existing.some((t) => t.message_id === messageId)) {
            return {
              conversation_id: convId,
              version: run.version ?? prev?.version ?? 0,
              busy: isActive,
              active_run_id: isActive ? run.run_id : null,
              items: existing.map((t) =>
                t.message_id === messageId
                  ? {
                      ...t,
                      run_id: run.run_id,
                      status: run.status,
                      reply: run.reply ?? null,
                      ui_blocks: run.ui_blocks ?? [],
                      completed_at: null,
                    }
                  : t
              ),
              has_more: prev?.has_more ?? false,
            };
          }
          const nextVersion = run.version ?? (prev?.version ?? 0) + 1;
          const nextTurn = {
            run_id: run.run_id,
            message_id: messageId,
            version: nextVersion,
            prompt,
            attachments,
            reply: run.reply ?? null,
            reply_kind: null,
            requested_fields: [],
            ui_blocks: run.ui_blocks ?? [],
            status: run.status,
            created_at: new Date().toISOString(),
            completed_at: null,
          };
          return {
            conversation_id: convId,
            version: nextVersion,
            busy:
              run.status === "QUEUED" ||
              run.status === "RUNNING" ||
              run.status === "STREAMING",
            active_run_id: run.run_id,
            items: [...existing, nextTurn],
            has_more: prev?.has_more ?? false,
          };
        }
      );
      setOptimisticTurn(null);
      void queryClient.invalidateQueries({
        queryKey: ["customer-ai-messages", convId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["customer-ai-conversations"],
      });
    },
    onError: (err) => {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể gửi tin nhắn tới trợ lý AI";
      toast.error(msg);
      setOptimisticTurn((prev) =>
        prev ? { ...prev, status: "failed", errorMessage: msg } : null
      );
      if (activeId) {
        void queryClient.invalidateQueries({
          queryKey: ["customer-ai-messages", activeId],
        });
      }
    },
  });

  const cancelMut = useMutation({
    mutationFn: async () => {
      if (!activeId || !messagesView?.active_run_id) return;
      await customerClientApi.cancelAiRun(activeId, messagesView.active_run_id);
    },
    onSuccess: () => {
      toast.info("Đã gửi yêu cầu dừng phản hồi AI");
      if (activeId) {
        void queryClient.invalidateQueries({
          queryKey: ["customer-ai-messages", activeId],
        });
      }
    },
    onError: () => toast.error("Không thể dừng lượt xử lý hiện tại"),
  });

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const remainingSlots = MAX_AI_IMAGES_PER_TURN - pendingImages.length;
    if (remainingSlots <= 0) {
      toast.error(`Tối đa ${MAX_AI_IMAGES_PER_TURN} ảnh cho mỗi lượt gửi.`);
      return;
    }
    if (files.length > remainingSlots) {
      toast.info(
        `Chỉ đính kèm tối đa ${MAX_AI_IMAGES_PER_TURN} ảnh mỗi lượt (đã lấy ${remainingSlots} ảnh đầu tiên).`
      );
    }
    for (const file of files.slice(0, remainingSlots)) {
      if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
        toast.error(`"${file.name}": chỉ hỗ trợ JPEG, PNG hoặc WEBP.`);
        continue;
      }
      if (file.size <= 0 || file.size > MAX_AI_IMAGE_BYTES) {
        toast.error(`"${file.name}": vượt quá giới hạn 5 MB.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        const base64 = dataUrl.includes(",") ? (dataUrl.split(",")[1] ?? "") : "";
        if (!base64) return;
        setPendingImages((prev) =>
          prev.length >= MAX_AI_IMAGES_PER_TURN
            ? prev
            : [
                ...prev,
                {
                  file,
                  name: file.name,
                  mimeType: file.type,
                  base64,
                  previewUrl: dataUrl,
                },
              ]
        );
      };
      reader.readAsDataURL(file);
    }
  }

  function sendPrompt(text: string) {
    const trimmed = text.trim();
    if ((!trimmed && pendingImages.length === 0) || sendMut.isPending || isBusy)
      return;

    const finalMessage =
      trimmed || "Hãy phân tích hình ảnh thiết bị này giúp tôi.";

    if (
      pendingImages.length === 0 &&
      CONFIRM_SHORTCUT_RE.test(finalMessage) &&
      latestServiceProposals.length > 0
    ) {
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
    sendMut.mutate({
      text: finalMessage,
      turn_type: "text",
      images: pendingImages,
    });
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

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-3 py-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 flex-1 justify-start gap-2 rounded-xl border-border/80 bg-background text-xs font-medium shadow-2xs hover:bg-muted/60"
          onClick={startNewDraftConversation}
        >
          <MessageSquarePlus className="size-4 text-primary" aria-hidden="true" />
          <span>Cuộc trò chuyện mới</span>
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-9 shrink-0 rounded-xl text-muted-foreground hover:text-foreground"
          onClick={() => refetchConvs()}
          disabled={convFetching}
          aria-label="Làm mới lịch sử"
        >
          <RefreshCw
            className={`size-4 ${convFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </Button>
      </div>

      <div className="px-3 pb-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm cuộc trò chuyện..."
            aria-label="Tìm kiếm lịch sử tư vấn AI"
            className="h-8 w-full rounded-lg border border-border/80 bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setSearchQuery("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="px-3 pb-1.5 pt-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Lịch sử tư vấn
        </p>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-4"
        aria-busy={convLoading && conversations.length === 0}
      >
        {convLoading && conversations.length === 0 ? (
          <div className="space-y-1.5 px-1">
            <Skeleton className="h-9 w-full rounded-lg" />
            <Skeleton className="h-9 w-full rounded-lg" />
            <Skeleton className="h-9 w-11/12 rounded-lg" />
            <Skeleton className="h-9 w-4/5 rounded-lg" />
          </div>
        ) : convError && conversations.length === 0 ? (
          <div className="p-2">
            <ErrorState
              title="Lỗi tải lịch sử AI"
              onRetry={() => refetchConvs()}
            />
          </div>
        ) : conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            {debouncedSearch
              ? "Không tìm thấy cuộc trò chuyện phù hợp."
              : "Chưa có cuộc trò chuyện nào."}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => {
              const isActive = activeId === c.id;
              const isRenaming = renamingId === c.id;
              const isRowPending = pendingConvIds.has(c.id);
              const isRowBusy = Boolean(c.busy) || Boolean(c.active_run_id);
              const displayTitle =
                c.title || c.preview || "Cuộc trò chuyện mới";
              return (
                <li key={c.id} className="group relative">
                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (isRowPending) return;
                        const trimmed = renameDraft.trim();
                        if (!trimmed || (c.title && trimmed === c.title.trim())) {
                          setRenamingId(null);
                          return;
                        }
                        updateConvMut.mutate({ id: c.id, title: trimmed });
                      }}
                      className="flex items-center gap-1 rounded-xl bg-muted px-2 py-1.5"
                    >
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setRenamingId(null);
                          }
                        }}
                        maxLength={120}
                        aria-label="Đổi tên cuộc trò chuyện"
                        className="min-w-0 flex-1 rounded bg-background px-1.5 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="submit"
                        aria-label="Lưu tên"
                        disabled={isRowPending}
                        className="rounded p-1 text-primary hover:bg-background"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Hủy đổi tên"
                        onClick={() => setRenamingId(null)}
                        className="rounded p-1 text-muted-foreground hover:bg-background"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <div
                      className={`flex w-full items-center gap-1 rounded-xl pr-1 transition-colors ${
                        isActive
                          ? "bg-muted font-medium text-foreground"
                          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      } ${isRowPending ? "opacity-70" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsDraftNew(false);
                          setSelectedId(c.id);
                          setMobileDrawerOpen(false);
                          setClarificationHint(null);
                          pendingDraftRef.current = null;
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-xs"
                      >
                        {isRowBusy ? (
                          <Spinner className="size-3.5 shrink-0 text-primary" />
                        ) : c.pinned ? (
                          <Pin
                            className="size-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        ) : (
                          <MessageSquare
                            className={`size-3.5 shrink-0 ${
                              isActive
                                ? "text-primary"
                                : "text-muted-foreground/70"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{displayTitle}</span>
                      </button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Tùy chọn cho ${displayTitle}`}
                            disabled={isRowPending}
                            onClick={(e) => e.stopPropagation()}
                            className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100 lg:size-7 ${
                              isActive || isRowPending
                                ? "opacity-100"
                                : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                            }`}
                          >
                            {isRowPending ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <MoreHorizontal
                                className="size-4"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem
                            onSelect={() => {
                              updateConvMut.mutate({
                                id: c.id,
                                pinned: !c.pinned,
                              });
                            }}
                          >
                            {c.pinned ? (
                              <PinOff className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Pin className="size-3.5" aria-hidden="true" />
                            )}
                            <span>{c.pinned ? "Bỏ ghim" : "Ghim lên đầu"}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              setRenamingId(c.id);
                              setRenameDraft(displayTitle);
                            }}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>Đổi tên</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            destructive
                            onSelect={() => setDeleteTarget(c)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            <span>Xóa cuộc trò chuyện</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  const showChatSkeleton =
    !optimisticTurn && (isInitialBoot || (Boolean(activeId) && msgLoading));
  const showWelcome =
    !optimisticTurn &&
    !showChatSkeleton &&
    (!activeId || (!msgError && turns.length === 0));

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-background sm:rounded-2xl sm:border sm:border-border/75 sm:shadow-xs">
      {/* Desktop collapsible sidebar */}
      {sidebarOpen ? (
        <aside className="hidden w-66 shrink-0 border-r border-border/70 bg-muted/25 lg:flex lg:flex-col">
          {sidebarContent}
        </aside>
      ) : null}

      {/* Mobile slide-over history drawer */}
      {mobileDrawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Lịch sử tư vấn AI"
        >
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-background shadow-xl">
            <div className="flex items-center justify-between border-b border-border/70 px-3 py-2.5">
              <span className="text-sm font-semibold text-foreground">
                AI Tư vấn HomeCare
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 rounded-lg"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng lịch sử"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="min-h-0 flex-1">{sidebarContent}</div>
          </aside>
        </div>
      ) : null}

      {/* Main chat canvas */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Minimal ChatGPT-style top bar */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-3 backdrop-blur-xs sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="hidden size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground lg:inline-flex"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? "Thu gọn thanh bên" : "Mở thanh bên"}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-9 shrink-0 rounded-xl text-muted-foreground hover:text-foreground lg:hidden"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở lịch sử tư vấn"
            >
              <History className="size-4" aria-hidden="true" />
            </Button>

            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
              </div>
              <h1 className="truncate text-sm font-semibold text-foreground">
                {activeConversation?.title || "Trợ lý AI HomeCare"}
              </h1>
              {isBusy ? (
                <Badge
                  variant="secondary"
                  className="gap-1.5 rounded-full px-2.5 text-[11px]"
                >
                  <Spinner className="size-3" />
                  Đang xử lý...
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-9 rounded-xl text-muted-foreground hover:text-foreground lg:hidden"
              onClick={startNewDraftConversation}
              aria-label="Tạo cuộc trò chuyện mới"
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
            </Button>
            {!sidebarOpen ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="hidden h-8 gap-1.5 rounded-lg px-2.5 text-xs lg:inline-flex"
                onClick={startNewDraftConversation}
              >
                <MessageSquarePlus className="size-3.5" aria-hidden="true" />
                <span>Mới</span>
              </Button>
            ) : null}
            {activeId ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-9 rounded-xl text-muted-foreground hover:text-foreground sm:size-8 sm:rounded-lg"
                onClick={() => refetchMessages()}
                aria-label="Tải lại hội thoại"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </header>

        {/* Scrollable message stream / Skeleton / Welcome screen */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {showChatSkeleton ? (
            <AiChatLoadingSkeleton />
          ) : showWelcome ? (
            <div className="flex flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6 sm:py-10">
              <div className="mx-auto my-auto w-full max-w-2xl space-y-6 sm:space-y-8">
                <div className="space-y-2.5 text-center sm:space-y-3">
                  <div className="mx-auto flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20 sm:size-12">
                    <Sparkles className="size-5 sm:size-6" aria-hidden="true" />
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    Tôi có thể giúp gì cho thiết bị nhà bạn?
                  </h2>
                  <p className="mx-auto max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    Chẩn đoán mã lỗi từ mô tả hoặc hình ảnh, tra cứu thiết bị &
                    bảo hành, gợi ý linh kiện và đặt lịch kỹ thuật viên ngay
                    trong hội thoại.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  {PROMPT_STARTERS.map((starter) => {
                    const Icon = starter.icon;
                    return (
                      <button
                        key={starter.prompt}
                        type="button"
                        disabled={sendMut.isPending || isBusy}
                        onClick={() => sendPrompt(starter.prompt)}
                        className="group flex flex-col items-start gap-1 rounded-2xl border border-border/80 bg-surface p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm disabled:pointer-events-none disabled:opacity-50 sm:gap-1.5 sm:p-4"
                      >
                        <div className="flex items-center gap-2 text-sm font-medium text-foreground group-hover:text-primary">
                          <Icon
                            className="size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{starter.label}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {starter.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : msgError ? (
            <div className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4">
              <ErrorState
                title="Không tải được tin nhắn"
                onRetry={() => refetchMessages()}
              />
            </div>
          ) : (
            <MessageScrollerProvider>
              <MessageScroller className="min-h-0 flex-1">
                <MessageScrollerViewport>
                  <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6 px-4 py-6 sm:px-6">
                    {turns.map((turn, turnIdx) => {
                      const isLatestTurn = turnIdx === turns.length - 1;
                      return (
                      <MessageScrollerItem
                        key={turn.message_id}
                        className="flex flex-col gap-5"
                      >
                        {/* User turn — clean right-aligned pill */}
                        <div className="flex justify-end">
                          <ExpandableUserBubble
                            text={turn.prompt}
                            attachments={turn.attachments}
                          />
                        </div>

                        {/* Assistant turn — open, readable, ChatGPT/Claude style */}
                        <div className="flex items-start gap-2.5 sm:gap-4">
                          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface text-primary shadow-2xs sm:size-8">
                            <Sparkles className="size-3.5 sm:size-4" aria-hidden="true" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-3">
                            {turn.status === "FAILED" ||
                            turn.status === "TIMED_OUT" ||
                            turn.status === "CANCELLED" ? (
                              <AiTaskStatus
                                status={turn.status}
                                errorText={turn.reply}
                                onRetry={() =>
                                  sendMut.mutate({
                                    text: turn.prompt,
                                    messageId: turn.message_id,
                                    retryFailed: true,
                                    uploadedAttachments: turn.attachments,
                                  })
                                }
                              />
                            ) : turn.reply ? (
                              <div className="space-y-1.5">
                                <ScannableAiReply
                                  text={turn.reply}
                                  leadText={turn.lead_text}
                                  blocks={turn.ui_blocks}
                                  defaultCollapsed={
                                    !isLatestTurn && turn.reply.length > 1000
                                  }
                                />
                                <div className="flex items-center gap-1 pt-0.5">
                                  <CopyReplyButton text={turn.reply} />
                                </div>
                              </div>
                            ) : activeStreamProgress &&
                              activeStreamProgress.runId === turn.run_id &&
                              activeStreamProgress.deltaText ? (
                              <div className="space-y-2">
                                <FormattedAiReply text={activeStreamProgress.deltaText} />
                                <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <Spinner className="size-3 text-primary" />
                                  <span>Đang truyền phản hồi...</span>
                                </div>
                              </div>
                            ) : (
                              <AiTaskStatus
                                status={
                                  turn.status === "COMPLETED"
                                    ? "RUNNING"
                                    : turn.status
                                }
                                statusLabel={
                                  activeStreamProgress &&
                                  activeStreamProgress.runId === turn.run_id
                                    ? activeStreamProgress.statusLabel
                                    : null
                                }
                              />
                            )}

                            {turn.ui_blocks && turn.ui_blocks.length > 0 ? (
                              <div className="space-y-3 pt-1">
                                {turn.ui_blocks.map((blk, idx) => {
                                  const rid = strVal(blk.resource_id);
                                  if (blk.type === "service_card") {
                                    const cardKey = `${turn.message_id}:svc:${idx}:${rid ?? idx}`;
                                    const completed =
                                      activeConvResults[cardKey];
                                    const formServiceId =
                                      activeConvForms[cardKey];
                                    return (
                                      <div key={cardKey} className="space-y-2.5">
                                        <AiExpandableServiceCard
                                          block={blk}
                                          hasCompletedBooking={Boolean(
                                            completed
                                          )}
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
                                            initialDeviceId={
                                              latestDetectedDeviceId
                                            }
                                            initialPrompt={turn.prompt}
                                            onCancel={() =>
                                              closeInlineBookingForm(cardKey)
                                            }
                                            onSuccess={recordCompletedBooking}
                                          />
                                        ) : null}
                                        {completed ? (
                                          <AiInlineBookingResultCard
                                            result={completed}
                                          />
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
                                      onSelectStructured={
                                        sendStructuredSelection
                                      }
                                      disabled={sendMut.isPending || isBusy}
                                    />
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </MessageScrollerItem>
                    );})}

                    {optimisticTurn &&
                    !turns.some(
                      (t) => t.message_id === optimisticTurn.messageId
                    ) ? (
                      <MessageScrollerItem
                        key={`optimistic-${optimisticTurn.messageId}`}
                        className="flex flex-col gap-4"
                      >
                        <div className="flex flex-col items-end gap-1.5">
                          <ExpandableUserBubble
                            text={optimisticTurn.prompt}
                            attachments={optimisticTurn.attachments}
                          />
                          {optimisticTurn.status === "failed" ? (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-destructive">
                              <span>Gửi thất bại</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-6 gap-1 rounded-md px-2 text-[11px]"
                                onClick={() =>
                                  sendMut.mutate(optimisticTurn.retryPayload)
                                }
                              >
                                <RotateCcw className="size-3" aria-hidden="true" />
                                Thử lại
                              </Button>
                              <button
                                type="button"
                                className="text-[11px] text-muted-foreground underline hover:text-foreground"
                                onClick={() => setOptimisticTurn(null)}
                              >
                                Xóa
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {optimisticTurn.status === "sending" ? (
                          <div className="flex items-start gap-2.5 sm:gap-4">
                            <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface text-primary shadow-2xs sm:size-8">
                              <Sparkles
                                className="size-3.5 sm:size-4"
                                aria-hidden="true"
                              />
                            </div>
                            <AiTaskStatus
                              status="QUEUED"
                              statusLabel="Đang gửi & phân tích yêu cầu..."
                            />
                          </div>
                        ) : null}
                      </MessageScrollerItem>
                    ) : null}

                    {clarificationHint ? (
                      <MessageScrollerItem key="clarification-hint">
                        <div className="flex items-start gap-3 sm:gap-4">
                          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface text-primary">
                            <Sparkles className="size-4" aria-hidden="true" />
                          </div>
                          <div className="rounded-xl border border-border/80 bg-muted/40 px-4 py-2.5 text-sm text-foreground">
                            {clarificationHint}
                          </div>
                        </div>
                      </MessageScrollerItem>
                    ) : null}
                    <div ref={bottomAnchorRef} aria-hidden="true" className="h-px shrink-0" />
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          )}
        </div>

        {/* Floating ChatGPT/Claude-style bottom composer */}
        <div className="shrink-0 bg-linear-to-t from-background via-background to-background/80 px-3 pb-3 pt-2 sm:px-6 sm:pb-4">
          <div className="mx-auto w-full max-w-3xl space-y-2">
            <form
              onSubmit={handleSend}
              className="rounded-2xl border border-border/80 bg-surface shadow-sm transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleImageSelect}
              />

              {pendingImages.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2.5 border-b border-border/60 px-3.5 py-2.5">
                  {pendingImages.map((img, idx) => (
                    <div key={`${img.name}-${idx}`} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="size-14 rounded-xl border border-border object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Gỡ ảnh ${img.name}`}
                        onClick={() =>
                          setPendingImages((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background shadow-xs transition-transform hover:scale-105"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <p className="text-[11px] text-muted-foreground">
                    {pendingImages.length}/{MAX_AI_IMAGES_PER_TURN} ảnh sẵn sàng gửi
                  </p>
                </div>
              ) : null}

              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  isInitialBoot
                    ? "Đang tải cuộc trò chuyện gần nhất..."
                    : "Mô tả thiết bị, mã lỗi hoặc đính kèm ảnh để AI chẩn đoán..."
                }
                disabled={sendMut.isPending || isBusy || isInitialBoot}
                className="max-h-60 min-h-12 w-full resize-none overflow-y-auto bg-transparent px-4 pb-1 pt-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (
                      !sendMut.isPending &&
                      !isBusy &&
                      !isInitialBoot &&
                      (draft.trim() || pendingImages.length > 0)
                    ) {
                      handleSend(e);
                    }
                  }
                }}
              />

              <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Đính kèm ảnh thiết bị"
                    disabled={
                      sendMut.isPending ||
                      isBusy ||
                      isInitialBoot ||
                      pendingImages.length >= MAX_AI_IMAGES_PER_TURN
                    }
                    className="h-8 gap-1.5 rounded-xl px-2.5 text-xs text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="size-4" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      Đính kèm ảnh ({pendingImages.length}/{MAX_AI_IMAGES_PER_TURN})
                    </span>
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden text-[11px] text-muted-foreground/80 sm:inline">
                    Enter để gửi · Shift+Enter xuống dòng
                  </span>
                  {isBusy && messagesView?.active_run_id ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={cancelMut.isPending}
                      className="h-8 gap-1.5 rounded-xl px-3 text-xs"
                      onClick={() => cancelMut.mutate()}
                    >
                      <Square className="size-3 fill-current" aria-hidden="true" />
                      <span>Dừng</span>
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="default"
                      size="icon"
                      aria-label="Gửi"
                      disabled={
                        sendMut.isPending ||
                        isBusy ||
                        isInitialBoot ||
                        (!draft.trim() && pendingImages.length === 0)
                      }
                      className="size-9 rounded-xl shadow-2xs transition-transform active:scale-95 sm:size-8"
                    >
                      {sendMut.isPending ? (
                        <Spinner className="size-4" />
                      ) : (
                        <ArrowUp className="size-4" aria-hidden="true" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </form>

            <p className="text-center text-[11px] text-muted-foreground/80">
              Trợ lý AI chỉ hỗ trợ tra cứu và tư vấn — mọi yêu cầu đặt lịch đều
              cần bạn xác nhận.
            </p>
          </div>
        </div>
      </div>

      {/* Confirmation dialog before deleting a conversation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Xóa cuộc trò chuyện?</DialogTitle>
            <DialogDescription>
              {deleteTarget &&
              (deleteTarget.busy || deleteTarget.active_run_id)
                ? "Cuộc trò chuyện này đang có phản hồi AI chạy dở. Xác nhận xóa sẽ dừng lượt xử lý hiện tại và xóa vĩnh viễn toàn bộ tin nhắn."
                : "Cuộc trò chuyện và toàn bộ tin nhắn bên trong sẽ bị xóa vĩnh viễn và không thể hoàn tác."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                deleteConvMut.isPending ||
                Boolean(deleteTarget && pendingConvIds.has(deleteTarget.id))
              }
              onClick={() => {
                if (deleteTarget) {
                  deleteConvMut.mutate(deleteTarget.id);
                }
              }}
            >
              Xóa cuộc trò chuyện
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
