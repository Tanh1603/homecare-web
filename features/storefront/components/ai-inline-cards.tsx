"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import {
  customerClientApi,
  type AddressSummary,
  type AiUiBlock,
  type DeviceSummary,
} from "@/features/storefront/api/storefront.client";
import { AddToCartButton } from "@/features/storefront/components/add-to-cart-button";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import {
  availableHourSlotsForDate,
  BOOKING_PRESET_OPTIONS,
  buildUpcomingBookingDays,
  computePresetBookingWindow,
  computeWindowForIsoDate,
  formatVnWindowLabel,
  getBookingDateBounds,
  type BookingPresetSlot,
} from "@/features/storefront/lib/booking-time-slot";
import {
  formatDurationMinutes,
  formatInspectionFeePolicy,
  formatWarrantyStartTrigger,
} from "@/features/storefront/lib/catalog-format";
import { formatVnd } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";
import { Textarea } from "@/shared/ui/textarea";

export interface InChatBookingResult {
  id: string;
  cardKey: string;
  kind: "booking" | "service_request";
  serviceId: string;
  serviceName: string;
  providerName?: string | null;
  windowLabel: string;
  priceVnd?: number | null;
  status: string;
  createdAt: string;
}

const STORAGE_KEY = "homecare_ai_inline_results_v1";

export function loadPersistedInlineResults(
  conversationId: string
): Record<string, InChatBookingResult> {
  if (typeof window === "undefined" || !conversationId) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<
      string,
      Record<string, InChatBookingResult>
    >;
    return parsed?.[conversationId] ?? {};
  } catch {
    return {};
  }
}

export function savePersistedInlineResult(
  conversationId: string,
  result: InChatBookingResult
): void {
  if (typeof window === "undefined" || !conversationId) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = (
      raw ? JSON.parse(raw) : {}
    ) as Record<string, Record<string, InChatBookingResult>>;
    parsed[conversationId] = {
      ...(parsed[conversationId] ?? {}),
      [result.cardKey]: result,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function strVal(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function numVal(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const BOOKING_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  OPEN: "Đang chờ báo giá",
  QUOTED: "Đã có báo giá",
  CONFIRMED: "Đã xác nhận",
  ASSIGNED: "Đã điều phối",
  MATCHING: "Đang tìm thợ",
  PLANNED: "Đã lên lịch",
  OFFERED: "Đang điều phối KTV",
  COMMITTED: "KTV đã nhận ca",
  EN_ROUTE: "KTV đang di chuyển",
  ARRIVED: "KTV đã đến nơi",
  IN_PROGRESS: "Đang thực hiện",
  WAITING_FOR_PARTS: "Chờ linh kiện",
  COMPLETED_PENDING_ACCEPTANCE: "Chờ nghiệm thu",
  ACCEPTED: "Đã nghiệm thu",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
};

export function formatBookingStatusVi(status?: string | null): string {
  if (!status) return "Chờ xác nhận";
  const upper = status.trim().toUpperCase();
  return BOOKING_STATUS_LABELS[upper] ?? status;
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  PAID: "Đã thanh toán",
  PARTIALLY_FULFILLED: "Giao một phần",
  DELIVERED: "Đã giao hàng",
  FULFILLED: "Đã hoàn tất giao hàng",
  CANCELLED: "Đã hủy",
  EXPIRED: "Đã hết hạn",
  REFUNDED: "Đã hoàn tiền",
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  UNPAID: "Chưa thanh toán",
  PENDING: "Chờ thanh toán",
  PAID: "Đã thanh toán",
  SUCCEEDED: "Đã thanh toán",
  REFUNDED: "Đã hoàn tiền",
  FAILED: "Thanh toán thất bại",
};

export function formatOrderStatusVi(status?: string | null): string {
  if (!status) return "Chờ xử lý";
  const upper = status.trim().toUpperCase();
  return ORDER_STATUS_LABELS[upper] ?? status;
}

export function formatPaymentStatusVi(status?: string | null): string {
  if (!status) return "Chờ xử lý";
  const upper = status.trim().toUpperCase();
  return PAYMENT_STATUS_LABELS[upper] ?? status;
}

function inferPresetFromPrompt(prompt?: string | null): BookingPresetSlot {
  const lower = (prompt ?? "").toLowerCase();
  if (lower.includes("chiều mai") || lower.includes("chieu mai")) {
    return "TOMORROW_AFTERNOON";
  }
  if (lower.includes("sáng mai") || lower.includes("sang mai")) {
    return "TOMORROW_MORNING";
  }
  if (lower.includes("ngay") || lower.includes("gấp") || lower.includes("hôm nay")) {
    return "NEXT_TWO_HOURS";
  }
  return "TOMORROW_MORNING";
}

export function AiExpandableServiceCard({
  block,
  hasCompletedBooking,
  isFormOpen,
  onStartBooking,
}: {
  block: AiUiBlock;
  hasCompletedBooking: boolean;
  isFormOpen: boolean;
  onStartBooking: (serviceId: string) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const title = strVal(block.title) || strVal(block.name) || "Dịch vụ HomeCare";
  const subtitle = strVal(block.subtitle);
  const resourceId = strVal(block.resource_id);
  const priceType = strVal(block.price_type);
  const priceVnd = numVal(block.price_vnd);
  const ratingAvg = numVal(block.rating_avg);
  const reviewCount = numVal(block.review_count);
  const durationMin = numVal(block.duration_minutes);
  const coverageMatched =
    typeof block.coverage_matched === "boolean" ? block.coverage_matched : null;
  const isBookable =
    block.bookable !== false && coverageMatched !== false;
  const slotUnverified = block.slot_verified === false;

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["ai-inline-service-detail", resourceId],
    queryFn: () => customerClientApi.getService(resourceId!),
    enabled: expanded && Boolean(resourceId),
    staleTime: 60_000,
  });

  const displayPrice = detail?.basePrice ?? priceVnd;
  const displayDuration = detail?.estimatedDurationMinutes ?? durationMin;
  const imageSrc = detail?.thumbnailUrl || detail?.imageUrl || detail?.galleryMedia?.[0]?.url;

  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 shadow-xs space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Wrench className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>{title}</span>
          </p>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <span className="shrink-0 text-sm font-bold text-primary-text tabular-nums">
          {displayPrice != null
            ? formatVnd(displayPrice)
            : priceType === "QUOTE_REQUIRED"
              ? "Báo giá"
              : "Liên hệ"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        {ratingAvg != null && reviewCount != null && reviewCount > 0 ? (
          <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
            <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
            {ratingAvg.toFixed(1)} ({reviewCount})
          </span>
        ) : null}
        {displayDuration != null ? (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden="true" />
            {formatDurationMinutes(displayDuration) ?? `${displayDuration} phút`}
          </span>
        ) : null}
        {priceType === "QUOTE_REQUIRED" ? (
          <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
            Khảo sát & báo giá
          </Badge>
        ) : (
          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
            Giá cố định
          </Badge>
        )}
        {coverageMatched === true ? (
          <Badge
            variant="outline"
            className="h-5 border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-700 dark:text-emerald-300"
          >
            Phục vụ khu vực bạn
          </Badge>
        ) : coverageMatched === false ? (
          <Badge
            variant="outline"
            className="h-5 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-800 dark:text-amber-200"
          >
            Ngoài khu vực phục vụ
          </Badge>
        ) : null}
      </div>

      {slotUnverified ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
          Chưa xác nhận được lịch trống theo giờ cụ thể — bạn có thể chọn khung giờ phù hợp khi gửi yêu cầu đặt lịch.
        </p>
      ) : null}

      {expanded ? (
        <div className="space-y-2.5 border-t border-border pt-2.5 text-xs">
          {detailLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : detail ? (
            <>
              {imageSrc ? (
                <MediaFrame
                  src={imageSrc}
                  alt={detail.name}
                  aspect="16/9"
                  kind="service"
                  className="max-h-40 rounded-lg"
                />
              ) : null}
              {detail.description || detail.shortDescription ? (
                <p className="leading-relaxed text-muted-foreground">
                  {detail.description || detail.shortDescription}
                </p>
              ) : null}
              <div className="grid gap-1.5 rounded-lg bg-surface-secondary/60 p-2.5 sm:grid-cols-2">
                {formatInspectionFeePolicy(detail.inspectionFeePolicy) ? (
                  <div>
                    <span className="text-muted-foreground">Khảo sát: </span>
                    <span className="font-medium text-foreground">
                      {formatInspectionFeePolicy(detail.inspectionFeePolicy)}
                    </span>
                  </div>
                ) : null}
                {detail.workmanshipDurationDays != null && detail.workmanshipDurationDays > 0 ? (
                  <div>
                    <span className="text-muted-foreground">Bảo hành tay nghề: </span>
                    <span className="font-medium text-foreground">
                      {detail.workmanshipDurationDays} ngày
                    </span>
                  </div>
                ) : null}
                {detail.coverageAreas && detail.coverageAreas.length > 0 ? (
                  <div className="sm:col-span-2">
                    <span className="text-muted-foreground">Khu vực phục vụ: </span>
                    <span className="font-medium text-foreground">
                      {detail.coverageAreas
                        .slice(0, 4)
                        .map((a) => [a.wardName, a.provinceName].filter(Boolean).join(", "))
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                ) : null}
              </div>
              {resourceId ? (
                <Link
                  href={`/services/${encodeURIComponent(resourceId)}`}
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  Mở trang đầy đủ
                  <ExternalLink className="size-3" aria-hidden="true" />
                </Link>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Không tải được thông tin chi tiết dịch vụ.</p>
          )}
        </div>
      ) : null}

      {resourceId ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3" aria-hidden="true" />
                Thu gọn
              </>
            ) : (
              <>
                <ChevronDown className="size-3" aria-hidden="true" />
                Xem chi tiết
              </>
            )}
          </Button>
          {!isBookable ? (
            <Badge
              variant="outline"
              className="h-7 border-amber-500/40 bg-amber-500/10 px-2 text-[11px] text-amber-800 dark:text-amber-200"
            >
              Ngoài khu vực — chỉ tham khảo
            </Badge>
          ) : !hasCompletedBooking ? (
            <Button
              type="button"
              size="sm"
              variant={isFormOpen ? "secondary" : "default"}
              className="h-7 px-2.5 text-xs"
              onClick={() => onStartBooking(resourceId)}
            >
              <Calendar className="size-3" aria-hidden="true" />
              {isFormOpen ? "Đang mở form bên dưới" : "Đặt lịch ngay"}
            </Button>
          ) : (
            <Badge variant="secondary" className="h-7 gap-1 px-2 text-[11px]">
              <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
              Đã đặt lịch
            </Badge>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AiExpandableProductCard({ block }: { block: AiUiBlock }) {
  const [expanded, setExpanded] = React.useState(false);
  const title = strVal(block.title) || strVal(block.name) || "Sản phẩm";
  const subtitle = strVal(block.subtitle);
  const resourceId = strVal(block.resource_id);
  const priceVnd = numVal(block.price_vnd);
  const installable = block.installable === true;

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["ai-inline-product-detail", resourceId],
    queryFn: () => customerClientApi.getProduct(resourceId!),
    enabled: expanded && Boolean(resourceId),
    staleTime: 60_000,
  });

  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 shadow-xs space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Package className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>{title}</span>
          </p>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {priceVnd != null ? (
          <span className="shrink-0 text-sm font-bold text-primary-text tabular-nums">
            {formatVnd(priceVnd)}
          </span>
        ) : null}
      </div>

      {installable ? (
        <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
          Hỗ trợ lắp đặt tại nhà
        </Badge>
      ) : null}

      {expanded ? (
        <div className="space-y-2 border-t border-border pt-2.5 text-xs">
          {detailLoading ? (
            <Skeleton className="h-20 w-full rounded-lg" />
          ) : detail ? (
            <>
              {detail.imageUrl ? (
                <MediaFrame
                  src={detail.imageUrl}
                  alt={detail.name}
                  aspect="4/3"
                  fit="contain"
                  kind="product"
                  className="max-h-36 rounded-lg"
                />
              ) : null}
              {detail.description ? (
                <p className="leading-relaxed text-muted-foreground">{detail.description}</p>
              ) : null}
              <div className="grid gap-1.5 rounded-lg bg-surface-secondary/60 p-2.5 sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Thương hiệu: </span>
                  <span className="font-medium text-foreground">{detail.brand}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Tồn kho: </span>
                  <span className="font-medium text-foreground">
                    {detail.availableQty > 0 ? `Còn ${detail.availableQty}` : "Tạm hết"}
                  </span>
                </div>
                {detail.warrantyMonths != null && detail.warrantyMonths > 0 ? (
                  <div>
                    <span className="text-muted-foreground">Bảo hành: </span>
                    <span className="font-medium text-foreground">
                      {detail.warrantyMonths} tháng
                      {formatWarrantyStartTrigger(detail.warrantyStartTrigger)
                        ? ` (${formatWarrantyStartTrigger(detail.warrantyStartTrigger)})`
                        : ""}
                    </span>
                  </div>
                ) : null}
                {detail.returnWindowDays != null && detail.returnWindowDays > 0 ? (
                  <div>
                    <span className="text-muted-foreground">Đổi trả: </span>
                    <span className="font-medium text-foreground">
                      {detail.returnWindowDays} ngày
                    </span>
                  </div>
                ) : null}
              </div>
              {resourceId ? (
                <Link
                  href={`/products/${encodeURIComponent(resourceId)}`}
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  Mở trang đầy đủ
                  <ExternalLink className="size-3" aria-hidden="true" />
                </Link>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Không tải được thông tin chi tiết sản phẩm.</p>
          )}
        </div>
      ) : null}

      {resourceId ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3" aria-hidden="true" />
                Thu gọn
              </>
            ) : (
              <>
                <ChevronDown className="size-3" aria-hidden="true" />
                Xem chi tiết
              </>
            )}
          </Button>
          <AddToCartButton
            productId={resourceId}
            productName={title}
            authenticated
            returnPath="/ai"
            variant="default"
            label="Thêm giỏ"
            className="h-7 px-2.5 text-xs"
          />
        </div>
      ) : null}
    </div>
  );
}

export function AiInlineBookingFormCard({
  cardKey,
  serviceId,
  initialDeviceId,
  initialPrompt,
  onCancel,
  onSuccess,
}: {
  cardKey: string;
  serviceId: string;
  initialDeviceId?: string | null;
  initialPrompt?: string | null;
  onCancel: () => void;
  onSuccess: (result: InChatBookingResult) => void;
}) {
  const queryClient = useQueryClient();
  const [anchorMillis] = React.useState(() => Date.now());
  const [selectedAddressId, setSelectedAddressId] = React.useState("");
  const [selectedDeviceId, setSelectedDeviceId] = React.useState(initialDeviceId ?? "");
  const [slotMode, setSlotMode] = React.useState<"preset" | "custom">("preset");
  const [preset, setPreset] = React.useState<BookingPresetSlot>(() =>
    inferPresetFromPrompt(initialPrompt)
  );
  const { minIsoDate, maxIsoDate } = React.useMemo(
    () => getBookingDateBounds(anchorMillis),
    [anchorMillis]
  );
  const upcomingDays = React.useMemo(
    () => buildUpcomingBookingDays(anchorMillis, 6),
    [anchorMillis]
  );
  const [customIsoDate, setCustomIsoDate] = React.useState(
    () => upcomingDays[1]?.isoDate ?? minIsoDate
  );
  const [customSlotIdx, setCustomSlotIdx] = React.useState(2);
  const [notes, setNotes] = React.useState(() => (initialPrompt ?? "").trim().slice(0, 500));
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  const { data: service, isLoading: serviceLoading } = useQuery({
    queryKey: ["ai-inline-service-detail", serviceId],
    queryFn: () => customerClientApi.getService(serviceId),
  });

  const { data: addresses = [], isLoading: addrLoading } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const { data: devices = [] } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
  });

  const effectiveAddressId =
    selectedAddressId ||
    (addresses.find((a) => a.defaultShipping) ?? addresses[0])?.id ||
    "";

  const isQuoteRequired =
    (service?.priceType ?? service?.pricingMode ?? "").toUpperCase() === "QUOTE_REQUIRED";
  const durationMinutes = service?.estimatedDurationMinutes ?? 60;

  const customSlots = React.useMemo(
    () => availableHourSlotsForDate(anchorMillis, customIsoDate),
    [anchorMillis, customIsoDate]
  );

  const selectedWindow = React.useMemo(() => {
    if (slotMode === "preset") {
      return computePresetBookingWindow(
        preset,
        anchorMillis,
        isQuoteRequired,
        durationMinutes
      );
    }
    const slot = customSlots[customSlotIdx] ?? customSlots[0];
    if (!slot) return null;
    return computeWindowForIsoDate(
      customIsoDate,
      slot,
      isQuoteRequired,
      durationMinutes
    );
  }, [
    slotMode,
    preset,
    anchorMillis,
    isQuoteRequired,
    durationMinutes,
    customSlots,
    customSlotIdx,
    customIsoDate,
  ]);

  const selectedAddress: AddressSummary | undefined = React.useMemo(
    () => addresses.find((a) => a.id === effectiveAddressId) ?? addresses[0],
    [addresses, effectiveAddressId]
  );

  const { data: availability, isFetching: checkingAvail } = useQuery({
    queryKey: [
      "ai-inline-availability",
      serviceId,
      selectedAddress?.id,
      selectedDeviceId,
      selectedWindow?.start,
      selectedWindow?.end,
    ],
    queryFn: () =>
      customerClientApi.previewBookingAvailability({
        serviceId,
        serviceAddressId: selectedAddress?.id,
        deviceId: selectedDeviceId || undefined,
        preferredStart: selectedWindow!.start,
        preferredEnd: selectedWindow!.end,
      }),
    enabled: Boolean(serviceId && selectedAddress && selectedWindow),
  });

  const isAvailable =
    !availability ||
    availability.status?.toUpperCase() === "AVAILABLE" ||
    availability.status?.toUpperCase() === "OK";

  const submitMut = useMutation({
    mutationFn: async () => {
      if (!service) throw new Error("Thiếu thông tin dịch vụ");
      if (!selectedAddress) throw new Error("Vui lòng chọn địa chỉ thực hiện");
      if (!selectedWindow) throw new Error("Vui lòng chọn khung giờ hợp lệ");

      if (isQuoteRequired) {
        const req = await customerClientApi.createServiceRequest(
          {
            requestType: "DIAGNOSTIC_QUOTE",
            serviceCategory: service.category,
            serviceOfferingId: serviceId,
            priceType: service.priceType ?? "QUOTE_REQUIRED",
            requiresOnsiteSurvey: true,
            inspectionFee: service.inspectionFee ?? undefined,
            inspectionFeePolicy: service.inspectionFeePolicy ?? undefined,
            deviceId: selectedDeviceId || undefined,
            preferredProviderId: service.providerId,
            serviceAddressId: selectedAddress.id,
            preferredStart: selectedWindow.start,
            preferredEnd: selectedWindow.end,
            issueDescription: notes.trim() || undefined,
          },
          idempotencyKey
        );
        return {
          id: req.id,
          cardKey,
          kind: "service_request" as const,
          serviceId,
          serviceName: service.name,
          providerName: service.providerName,
          windowLabel: formatVnWindowLabel(selectedWindow),
          priceVnd: service.basePrice,
          status: req.status || "OPEN",
          createdAt: new Date().toISOString(),
        };
      }

      const booking = await customerClientApi.createBooking({
        serviceId,
        serviceAddressId: selectedAddress.id,
        deviceId: selectedDeviceId || undefined,
        preferredStart: selectedWindow.start,
        preferredEnd: selectedWindow.end,
        notes: notes.trim() || undefined,
        clientRequestId: idempotencyKey,
      });
      return {
        id: booking.id,
        cardKey,
        kind: "booking" as const,
        serviceId,
        serviceName: service.name,
        providerName: service.providerName,
        windowLabel: formatVnWindowLabel(selectedWindow),
        priceVnd: service.basePrice,
        status: booking.status || "PENDING",
        createdAt: new Date().toISOString(),
      };
    },
    onSuccess: (result) => {
      toast.success(
        result.kind === "service_request"
          ? "Đã gửi yêu cầu khảo sát & báo giá"
          : "Đặt lịch dịch vụ thành công"
      );
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-service-requests"] });
      onSuccess(result);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo lịch hẹn. Vui lòng thử lại."
      );
    },
  });

  const canSubmit =
    Boolean(service) &&
    Boolean(selectedAddress) &&
    Boolean(selectedWindow) &&
    !submitMut.isPending &&
    isAvailable;

  return (
    <div
      data-testid="ai-inline-booking-form"
      className="rounded-xl border-2 border-primary/40 bg-surface p-4 shadow-sm space-y-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Calendar className="size-4 text-primary" aria-hidden="true" />
            {isQuoteRequired ? "Thông tin yêu cầu khảo sát & báo giá" : "Thông tin đặt lịch"}
          </p>
          <p className="text-xs text-muted-foreground">
            Xác nhận thông tin trước khi gửi trực tiếp tới hệ thống HomeCare.
          </p>
        </div>
        {service?.basePrice != null ? (
          <span className="shrink-0 text-sm font-bold text-primary-text tabular-nums">
            {formatVnd(service.basePrice)}
          </span>
        ) : null}
      </div>

      {serviceLoading || addrLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : !service ? (
        <p className="text-xs text-destructive">Không tải được thông tin dịch vụ.</p>
      ) : (
        <>
          <div className="rounded-lg bg-surface-secondary/60 px-3 py-2 text-xs">
            <p className="font-semibold text-foreground">{service.name}</p>
            {service.providerName ? (
              <p className="text-muted-foreground">{service.providerName}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`addr-${cardKey}`} className="flex items-center gap-1 text-xs">
                <MapPin className="size-3.5 text-primary" aria-hidden="true" />
                Địa chỉ thực hiện
              </Label>
              {addresses.length === 0 ? (
                <p className="text-xs text-destructive">
                  Chưa có địa chỉ đã lưu.{" "}
                  <Link href="/appliances" className="underline">
                    Thêm địa chỉ
                  </Link>
                </p>
              ) : (
                <NativeSelect
                  id={`addr-${cardKey}`}
                  value={effectiveAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                >
                  {addresses.map((addr) => (
                    <NativeSelectOption key={addr.id} value={addr.id}>
                      {[addr.label, addr.addressLine, addr.provinceName]
                        .filter(Boolean)
                        .join(" — ")}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor={`dev-${cardKey}`} className="text-xs">
                Thiết bị (không bắt buộc)
              </Label>
              <NativeSelect
                id={`dev-${cardKey}`}
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
              >
                <NativeSelectOption value="">Không chọn thiết bị</NativeSelectOption>
                {devices.map((dev: DeviceSummary) => (
                  <NativeSelectOption key={dev.id} value={dev.id}>
                    {dev.name || [dev.brand, dev.model].filter(Boolean).join(" ") || dev.id}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Ngày & khung giờ thực hiện</Label>
            <div className="flex flex-wrap gap-1.5">
              {BOOKING_PRESET_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  type="button"
                  size="sm"
                  variant={slotMode === "preset" && preset === opt.id ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    setSlotMode("preset");
                    setPreset(opt.id);
                  }}
                >
                  {opt.label}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant={slotMode === "custom" ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setSlotMode("custom")}
              >
                Chọn ngày & giờ khác
              </Button>
            </div>

            {slotMode === "custom" ? (
              <div className="space-y-2 rounded-lg border border-border p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {upcomingDays.map((d) => (
                      <Button
                        key={d.isoDate}
                        type="button"
                        size="sm"
                        variant={customIsoDate === d.isoDate ? "default" : "outline"}
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          setCustomIsoDate(d.isoDate);
                          setCustomSlotIdx(0);
                        }}
                      >
                        {d.label}
                      </Button>
                    ))}
                  </div>
                  <input
                    type="date"
                    aria-label="Chọn ngày khác"
                    min={minIsoDate}
                    max={maxIsoDate}
                    value={customIsoDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setCustomIsoDate(e.target.value);
                        setCustomSlotIdx(0);
                      }
                    }}
                    className="h-7 rounded-md border border-border bg-background px-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-5 gap-1 sm:grid-cols-6">
                  {customSlots.map((slot, idx) => (
                    <Button
                      key={slot.label}
                      type="button"
                      size="sm"
                      variant={customSlotIdx === idx ? "default" : "outline"}
                      className="h-7 px-1 text-[11px] tabular-nums"
                      onClick={() => setCustomSlotIdx(idx)}
                    >
                      {slot.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedWindow ? (
              <p className="text-xs text-muted-foreground">
                Khung giờ:{" "}
                <span className="font-medium text-foreground">
                  {formatVnWindowLabel(selectedWindow)}
                </span>
              </p>
            ) : null}

            {checkingAvail ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Spinner className="size-3" /> Đang kiểm tra khung giờ trống...
              </p>
            ) : availability ? (
              isAvailable ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Khung giờ khả dụng, sẵn sàng tiếp nhận.
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  {availability.messages?.[0] ||
                    "Khung giờ hoặc khu vực này hiện chưa khả dụng."}
                </p>
              )
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor={`notes-${cardKey}`} className="text-xs">
              Ghi chú tình trạng thiết bị
            </Label>
            <Textarea
              id={`notes-${cardKey}`}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mô tả triệu chứng để kỹ thuật viên chuẩn bị dụng cụ..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <div className="text-xs text-muted-foreground">
              Tổng dự kiến:{" "}
              <span className="font-bold text-foreground tabular-nums">
                {service.basePrice != null ? formatVnd(service.basePrice) : "Theo báo giá"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitMut.isPending}
                onClick={onCancel}
              >
                Hủy
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!canSubmit}
                onClick={() => submitMut.mutate()}
              >
                {submitMut.isPending ? <Spinner data-icon="inline-start" /> : null}
                {isQuoteRequired ? "Xác nhận gửi yêu cầu" : "Xác nhận đặt lịch"}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AiInlineBookingResultCard({
  result,
}: {
  result: InChatBookingResult;
}) {
  const [trackingOpen, setTrackingOpen] = React.useState(false);

  const {
    data: liveBooking,
    isFetching: bookingFetching,
    refetch: refetchBooking,
  } = useQuery({
    queryKey: ["ai-inline-booking-track", result.id],
    queryFn: () => customerClientApi.getBooking(result.id),
    enabled: trackingOpen && result.kind === "booking",
  });

  const {
    data: liveRequests = [],
    isFetching: reqFetching,
    refetch: refetchReq,
  } = useQuery({
    queryKey: ["ai-inline-request-track", result.id],
    queryFn: () => customerClientApi.listServiceRequests(),
    enabled: trackingOpen && result.kind === "service_request",
  });

  const liveReq = liveRequests.find((r) => r.id === result.id);
  const currentStatus =
    liveBooking?.status ?? liveReq?.status ?? result.status;
  const isFetching = bookingFetching || reqFetching;

  return (
    <div
      data-testid="ai-inline-booking-result"
      className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3.5 text-sm space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {result.kind === "service_request"
            ? "Đã gửi yêu cầu khảo sát & báo giá"
            : "Đặt lịch thành công"}
        </p>
        <Badge variant="outline" className="text-[11px]">
          {formatBookingStatusVi(currentStatus)}
        </Badge>
      </div>

      <div className="space-y-1 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{result.serviceName}</p>
        {result.providerName ? <p>Đơn vị: {result.providerName}</p> : null}
        <p>
          Mã:{" "}
          <span className="font-mono text-foreground">
            {result.id.slice(0, 8).toUpperCase()}
          </span>
        </p>
        <p>Thời gian: {result.windowLabel}</p>
        {result.priceVnd != null ? (
          <p>
            Chi phí dự kiến:{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatVnd(result.priceVnd)}
            </span>
          </p>
        ) : null}
      </div>

      {trackingOpen ? (
        <div className="space-y-2 border-t border-emerald-500/20 pt-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-foreground">
              Trạng thái trực tiếp từ hệ thống
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              disabled={isFetching}
              onClick={() =>
                result.kind === "booking" ? refetchBooking() : refetchReq()
              }
            >
              <RefreshCw
                className={`size-3 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Làm mới
            </Button>
          </div>
          {isFetching && !liveBooking && !liveReq ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <div className="rounded-lg bg-background/80 p-2.5 space-y-1">
              <p>
                Trạng thái hiện tại:{" "}
                <span className="font-semibold text-foreground">
                  {formatBookingStatusVi(currentStatus)}
                </span>
              </p>
              {liveBooking?.address ? (
                <p className="text-muted-foreground">
                  Địa chỉ: {liveBooking.address}
                </p>
              ) : null}
              {liveBooking?.assignedTechnicianName ? (
                <p className="text-muted-foreground">
                  Kỹ thuật viên: {liveBooking.assignedTechnicianName}
                </p>
              ) : null}
              <Link
                href={
                  result.kind === "booking"
                    ? `/bookings/${encodeURIComponent(result.id)}`
                    : "/bookings"
                }
                className="inline-flex items-center gap-1 pt-1 text-[11px] text-primary hover:underline"
              >
                Mở trang đầy đủ
                <ExternalLink className="size-3" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 pt-0.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={() => setTrackingOpen((prev) => !prev)}
        >
          <ShieldCheck className="size-3" aria-hidden="true" />
          {trackingOpen ? "Ẩn theo dõi" : "Theo dõi lịch hẹn"}
        </Button>
      </div>
    </div>
  );
}

export function AiMaintenanceActionCard({
  block,
  cardKey,
}: {
  block: AiUiBlock;
  cardKey: string;
}) {
  const [confirmed, setConfirmed] = React.useState(false);
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const action = strVal(block.action);
  const title = strVal(block.title) || "Thao tác lịch bảo trì";
  const subtitle = strVal(block.subtitle);
  const deviceLabel = strVal(block.device_label);
  const deviceId = strVal(block.device_id);
  const resourceId = strVal(block.resource_id);
  const dueOn = strVal(block.due_on);
  const cadenceMonths = numVal(block.cadence_months);
  const desiredEnabled =
    typeof block.desired_enabled === "boolean" ? block.desired_enabled : true;
  const leadDays = numVal(block.reminder_lead_time_days) ?? 7;

  const confirmMut = useMutation({
    mutationFn: async () => {
      if (action === "create_maintenance_schedule") {
        if (!deviceId || !dueOn || !cadenceMonths) {
          throw new Error("Thiếu thông tin thiết bị hoặc chu kỳ bảo trì.");
        }
        return customerClientApi.createMaintenanceSchedule(
          deviceId,
          {
            title,
            cadenceMonths,
            dueOn,
            reminderEnabled: desiredEnabled,
            reminderLeadTimeDays: leadDays,
          },
          idempotencyKey
        );
      }
      if (action === "set_maintenance_reminder") {
        if (!resourceId) throw new Error("Thiếu mã lịch bảo trì.");
        return customerClientApi.updateMaintenanceSchedule(resourceId, {
          reminderEnabled: desiredEnabled,
        });
      }
      throw new Error("Thao tác bảo trì chưa được hỗ trợ.");
    },
    onSuccess: () => {
      setConfirmed(true);
      toast.success("Đã cập nhật lịch bảo trì thành công");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể thực hiện thao tác bảo trì");
    },
  });

  return (
    <div
      data-testid={`ai-maintenance-action-${cardKey}`}
      className={`rounded-xl border p-3.5 text-xs space-y-2 ${
        confirmed
          ? "border-emerald-500/40 bg-emerald-500/5"
          : "border-primary/40 bg-surface"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">{title}</p>
          {subtitle ? <p className="text-muted-foreground">{subtitle}</p> : null}
          {deviceLabel ? (
            <p className="text-muted-foreground">Thiết bị: {deviceLabel}</p>
          ) : null}
        </div>
        {confirmed ? (
          <Badge variant="secondary" className="gap-1">
            <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
            Đã xác nhận
          </Badge>
        ) : (
          <Badge variant="outline">Cần xác nhận</Badge>
        )}
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {cadenceMonths ? <span>Chu kỳ: {cadenceMonths} tháng</span> : null}
        {dueOn ? <span>Ngày đến hạn: {dueOn}</span> : null}
      </div>
      {!confirmed ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            className="h-7 px-2.5 text-xs"
            disabled={confirmMut.isPending}
            onClick={() => confirmMut.mutate()}
          >
            {confirmMut.isPending ? <Spinner data-icon="inline-start" /> : null}
            Xác nhận thực hiện
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function AiMaintenancePlanCard({
  block,
  onQuickPrompt,
  disabled,
}: {
  block: AiUiBlock;
  onQuickPrompt: (prompt: string) => void;
  disabled: boolean;
}) {
  const title = strVal(block.title) || "Kế hoạch bảo dưỡng đề xuất";
  const items = Array.isArray(block.items)
    ? (block.items as Array<Record<string, unknown>>)
    : [];
  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 text-xs space-y-2">
      <p className="font-semibold text-foreground">{title}</p>
      {items.length > 0 ? (
        <ul className="space-y-1.5">
          {items.slice(0, 6).map((item, idx) => {
            const devName = strVal(item.device_label) || strVal(item.deviceName) || `Thiết bị #${idx + 1}`;
            const task = strVal(item.title) || strVal(item.recommended_action) || "Bảo dưỡng định kỳ";
            const due = strVal(item.due_on) || strVal(item.recommended_date);
            return (
              <li
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-secondary/60 px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{devName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {[task, due ? `Hạn: ${due}` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  className="h-6 px-2 text-[11px]"
                  onClick={() => onQuickPrompt(`Tìm dịch vụ bảo dưỡng cho ${devName}`)}
                >
                  Tìm dịch vụ
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function AiExpandableBookingCard({ block }: { block: AiUiBlock }) {
  const [expanded, setExpanded] = React.useState(false);
  const title = strVal(block.title) || "Lịch hẹn dịch vụ";
  const subtitle = strVal(block.subtitle);
  const resourceId = strVal(block.resource_id);
  const status = strVal(block.status);
  const priceVnd = numVal(block.price_vnd);

  const { data: liveBooking, isFetching, refetch } = useQuery({
    queryKey: ["ai-inline-booking-card", resourceId],
    queryFn: () => customerClientApi.getBooking(resourceId!),
    enabled: expanded && Boolean(resourceId),
  });

  const displayStatus = liveBooking?.status ?? status;

  return (
    <div className="rounded-xl border border-border bg-surface p-3 text-xs space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{title}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {[subtitle, priceVnd != null ? formatVnd(priceVnd) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {displayStatus ? (
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {formatBookingStatusVi(displayStatus)}
          </Badge>
        ) : null}
      </div>

      {expanded && resourceId ? (
        <div className="space-y-1.5 border-t border-border pt-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-foreground">Chi tiết & tiến trình</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              <RefreshCw className={`size-3 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
              Làm mới
            </Button>
          </div>
          {isFetching && !liveBooking ? (
            <Skeleton className="h-10 w-full" />
          ) : liveBooking ? (
            <div className="rounded-lg bg-surface-secondary/60 p-2 space-y-0.5">
              <p>Trạng thái: <span className="font-medium text-foreground">{formatBookingStatusVi(liveBooking.status)}</span></p>
              {liveBooking.address ? <p className="text-muted-foreground">Địa chỉ: {liveBooking.address}</p> : null}
              {liveBooking.assignedTechnicianName ? (
                <p className="text-muted-foreground">KTV: {liveBooking.assignedTechnicianName}</p>
              ) : null}
            </div>
          ) : null}
          <Link
            href={`/bookings/${encodeURIComponent(resourceId)}`}
            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
          >
            Mở trang đầy đủ
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {resourceId ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Thu gọn" : "Theo dõi lịch hẹn"}
        </Button>
      ) : null}
    </div>
  );
}

export function AiExpandableOrderCard({ block }: { block: AiUiBlock }) {
  const [expanded, setExpanded] = React.useState(false);
  const title = strVal(block.title) || "Đơn hàng";
  const subtitle = strVal(block.subtitle);
  const resourceId = strVal(block.resource_id);
  const status = strVal(block.status);
  const priceVnd = numVal(block.price_vnd);

  const { data: liveOrder, isFetching } = useQuery({
    queryKey: ["ai-inline-order-card", resourceId],
    queryFn: () => customerClientApi.getOrder(resourceId!),
    enabled: expanded && Boolean(resourceId),
  });

  const displayStatus = liveOrder?.status ?? status;
  const displaySubtitle = React.useMemo(() => {
    const parts = (subtitle ?? "").split("·").map((s) => s.trim()).filter(Boolean);
    const localized = parts.map((p) => {
      const upper = p.toUpperCase();
      return ORDER_STATUS_LABELS[upper] ?? PAYMENT_STATUS_LABELS[upper] ?? p;
    });
    if (priceVnd != null) localized.push(formatVnd(priceVnd));
    return localized.join(" · ");
  }, [subtitle, priceVnd]);

  return (
    <div className="rounded-xl border border-border bg-surface p-3 text-xs space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{title}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {displaySubtitle}
          </p>
        </div>
        {displayStatus ? (
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {formatOrderStatusVi(displayStatus)}
          </Badge>
        ) : null}
      </div>

      {expanded && resourceId ? (
        <div className="space-y-1.5 border-t border-border pt-2">
          {isFetching && !liveOrder ? (
            <Skeleton className="h-10 w-full" />
          ) : liveOrder ? (
            <div className="rounded-lg bg-surface-secondary/60 p-2 space-y-0.5">
              <p>Trạng thái đơn: <span className="font-medium text-foreground">{formatOrderStatusVi(liveOrder.status)}</span></p>
              {liveOrder.paymentMethod ? (
                <p className="text-muted-foreground">
                  Thanh toán: {liveOrder.paymentMethod} ({formatPaymentStatusVi(liveOrder.paymentStatus)})
                </p>
              ) : null}
              {liveOrder.totalAmount != null ? (
                <p className="text-muted-foreground">Tổng tiền: {formatVnd(liveOrder.totalAmount)}</p>
              ) : null}
            </div>
          ) : null}
          <Link
            href={`/orders/${encodeURIComponent(resourceId)}`}
            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
          >
            Mở trang đầy đủ
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {resourceId ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Thu gọn" : "Xem chi tiết đơn"}
        </Button>
      ) : null}
    </div>
  );
}

export function AiQuotationCard({ block }: { block: AiUiBlock }) {
  const title = strVal(block.title) || "Báo giá dịch vụ";
  const subtitle = strVal(block.subtitle);
  const requestId = strVal(block.request_id);
  const priceVnd = numVal(block.price_vnd);
  const status = strVal(block.status);

  return (
    <div className="rounded-xl border border-border bg-surface p-3 text-xs space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{title}</p>
          {subtitle ? <p className="text-[11px] text-muted-foreground">{subtitle}</p> : null}
        </div>
        {priceVnd != null ? (
          <span className="shrink-0 font-bold text-primary-text tabular-nums">
            {formatVnd(priceVnd)}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {status ? <Badge variant="outline">{formatBookingStatusVi(status)}</Badge> : <span />}
        {requestId ? (
          <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-xs">
            <Link href="/bookings">Xem & duyệt báo giá</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
