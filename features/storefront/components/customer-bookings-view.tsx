"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  customerClientApi,
  type ServiceRequestSummary,
} from "@/features/storefront/api/storefront.client";
import { AddressFormDialog } from "@/features/storefront/components/address-form-dialog";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import {
  BOOKING_PRESET_OPTIONS,
  MAX_BOOKING_HORIZON_DAYS,
  availableHourSlotsForDate,
  buildUpcomingBookingDays,
  computePresetBookingWindow,
  computeWindowForIsoDate,
  formatVnWindowLabel,
  getBookingDateBounds,
  slotsFromSuggestedWindows,
  type BookingPresetSlot,
} from "@/features/storefront/lib/booking-time-slot";
import { formatBookingServiceName } from "@/features/org-ops/lib/service-labels";
import {
  formatDurationMinutes,
  formatInspectionFeePolicy,
  formatServicePrice,
  isQuoteService,
  resolveServiceImage,
} from "@/features/storefront/lib/catalog-format";
import { uploadMediaFile } from "@/shared/api/media-upload";
import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { cn, formatDateTime, formatVnd } from "@/shared/lib/utils";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";

const MAX_ISSUE_MEDIA = 5;

type BookingStatusTab = "ALL" | "ACTIVE" | "PENDING_ACCEPTANCE" | "COMPLETED" | "CANCELLED";

const BOOKING_TABS: Array<{ id: BookingStatusTab; label: string }> = [
  { id: "ALL", label: "Tất cả" },
  { id: "ACTIVE", label: "Đang diễn ra" },
  { id: "PENDING_ACCEPTANCE", label: "Chờ nghiệm thu" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "CANCELLED", label: "Đã hủy" },
];

function matchesBookingTab(status: string, tab: BookingStatusTab): boolean {
  if (tab === "ALL") return true;
  const st = status.toUpperCase();
  switch (tab) {
    case "ACTIVE":
      return [
        "REQUESTED",
        "PENDING",
        "ASSIGNED",
        "CONFIRMED",
        "IN_PROGRESS",
        "WAITING_FOR_PARTS",
      ].includes(st);
    case "PENDING_ACCEPTANCE":
      return st === "COMPLETED_PENDING_ACCEPTANCE";
    case "COMPLETED":
      return ["COMPLETED", "ACCEPTED"].includes(st);
    case "CANCELLED":
      return ["CANCELLED", "REJECTED", "CLOSED_UNRESOLVED"].includes(st);
    default:
      return true;
  }
}

interface UploadedIssuePhoto {
  mediaId: string;
  previewUrl: string;
  fileName: string;
}

export function CustomerBookingsView({
  initialServiceId,
  initialMode = "bookings",
}: {
  initialServiceId?: string;
  initialMode?: "bookings" | "quotes";
}) {
  if (initialServiceId) {
    return <BookingCreateFlow serviceId={initialServiceId} />;
  }
  return <BookingHistoryWorkspace initialMode={initialMode} />;
}

/* -------------------------------------------------------------------------- */
/* Focused Booking Creation Flow (Synced 1:1 with Mobile Auto-Dispatch)       */
/* -------------------------------------------------------------------------- */

function BookingCreateFlow({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [addrDialogOpen, setAddrDialogOpen] = React.useState(false);
  const [addressId, setAddressId] = React.useState("");
  const [deviceId, setDeviceId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  // Time slot state matching Mobile BookingTimeSlot.kt (6 quick days + any date within 30 days)
  const [anchorMillis] = React.useState(() => Date.now());
  const dateBounds = React.useMemo(
    () => getBookingDateBounds(anchorMillis, MAX_BOOKING_HORIZON_DAYS),
    [anchorMillis]
  );
  const upcomingDays = React.useMemo(
    () => buildUpcomingBookingDays(anchorMillis, 6),
    [anchorMillis]
  );
  const [useCustomSchedule, setUseCustomSchedule] = React.useState(false);
  const [selectedPreset, setSelectedPreset] = React.useState<BookingPresetSlot | null>(
    "TOMORROW_MORNING"
  );
  const [customIsoDate, setCustomIsoDate] = React.useState(
    () => buildUpcomingBookingDays(Date.now(), 2)[1]?.isoDate ?? dateBounds.minIsoDate
  );
  const [customSlotLabel, setCustomSlotLabel] = React.useState<string | null>(null);

  // Issue photos upload state
  const [issuePhotos, setIssuePhotos] = React.useState<UploadedIssuePhoto[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const idempotencyRef = React.useRef<{ fingerprint: string; key: string } | null>(null);

  React.useEffect(() => {
    return () => {
      for (const p of issuePhotos) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: selectedService, isLoading: svcLoading } = useQuery({
    queryKey: ["customer-booking-service", serviceId],
    queryFn: () => customerClientApi.getService(serviceId),
  });
  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });
  const { data: devices = [] } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
  });

  const effectiveAddressId =
    addressId ||
    (addresses.find((a) => a.defaultShipping ?? a.isDefault) ?? addresses[0])?.id ||
    "";

  const effectiveAddress =
    addresses.find((a) => a.id === effectiveAddressId) ?? null;

  const needsQuote = Boolean(selectedService && isQuoteService(selectedService));
  const durationMinutes =
    selectedService?.estimatedDurationMinutes && selectedService.estimatedDurationMinutes > 0
      ? selectedService.estimatedDurationMinutes
      : 60;

  // Live service-level day availability (GET /api/v1/services/{serviceId}/availability)
  const dayAvailabilityQuery = useQuery({
    queryKey: [
      "service-day-availability",
      serviceId,
      customIsoDate,
      effectiveAddress?.provinceCode ?? "",
      effectiveAddress?.wardCode ?? "",
    ],
    queryFn: () =>
      customerClientApi.getServiceAvailability(serviceId, {
        date: customIsoDate,
        provinceCode: effectiveAddress?.provinceCode ?? null,
        wardCode: effectiveAddress?.wardCode ?? null,
      }),
    enabled: Boolean(selectedService && useCustomSchedule && customIsoDate),
    staleTime: 20_000,
    retry: false,
  });

  const fallbackSlots = React.useMemo(
    () => availableHourSlotsForDate(anchorMillis, customIsoDate),
    [anchorMillis, customIsoDate]
  );
  const derivedDayAvailability = React.useMemo(() => {
    const data = dayAvailabilityQuery.data;
    if (!data) return null;
    if (data.coverageMatched === false) {
      return { slots: [], nextAvailableIsoDate: null };
    }
    return slotsFromSuggestedWindows(
      customIsoDate,
      data.suggestedWindows ?? [],
      data.durationMinutes > 0 ? data.durationMinutes : durationMinutes,
      needsQuote
    );
  }, [dayAvailabilityQuery.data, customIsoDate, durationMinutes, needsQuote]);

  const isDayAvailabilityLoading =
    useCustomSchedule &&
    (svcLoading || Boolean(selectedService)) &&
    !dayAvailabilityQuery.data &&
    !dayAvailabilityQuery.isError;

  const customSlots = derivedDayAvailability
    ? derivedDayAvailability.slots
    : dayAvailabilityQuery.isError
      ? fallbackSlots
      : [];
  const effectiveCustomSlot =
    (customSlotLabel
      ? customSlots.find((s) => s.label === customSlotLabel)
      : null) ??
    customSlots[0] ??
    null;

  const bookingWindow = React.useMemo(() => {
    if (useCustomSchedule) {
      if (!effectiveCustomSlot) return null;
      return computeWindowForIsoDate(
        customIsoDate,
        effectiveCustomSlot,
        needsQuote,
        durationMinutes
      );
    }
    if (!selectedPreset) return null;
    return computePresetBookingWindow(
      selectedPreset,
      anchorMillis,
      needsQuote,
      durationMinutes
    );
  }, [
    useCustomSchedule,
    effectiveCustomSlot,
    customIsoDate,
    anchorMillis,
    needsQuote,
    durationMinutes,
    selectedPreset,
  ]);

  const selectedDevice = devices.find((d) => d.id === deviceId) ?? null;

  // Live availability preview for FIXED services (mirrors Mobile BookingViewModel.previewAvailability)
  const availabilityQuery = useQuery({
    queryKey: [
      "booking-availability-preview",
      serviceId,
      effectiveAddressId,
      deviceId,
      bookingWindow?.start,
      bookingWindow?.end,
    ],
    queryFn: () =>
      customerClientApi.previewBookingAvailability({
        serviceId,
        serviceAddressId: effectiveAddressId || null,
        deviceId: deviceId || null,
        deviceType: selectedDevice?.deviceType ?? null,
        preferredStart: bookingWindow?.start ?? null,
        preferredEnd: bookingWindow?.end ?? null,
      }),
    enabled: Boolean(
      selectedService && effectiveAddressId && bookingWindow?.start
    ),
    staleTime: 20_000,
    retry: false,
  });

  async function handleSelectFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const remaining = MAX_ISSUE_MEDIA - issuePhotos.length;
    if (remaining <= 0) {
      toast.error(`Tối đa ${MAX_ISSUE_MEDIA} ảnh mô tả sự cố`);
      return;
    }
    const picked = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, remaining);
    if (picked.length === 0) {
      toast.error("Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP)");
      return;
    }

    setUploadingPhotos(true);
    try {
      for (const file of picked) {
        const uploaded = await uploadMediaFile({
          purpose: "PRIVATE_IMAGE",
          file,
          scope: "personal",
          documentType: "BOOKING_ISSUE",
        });
        if (uploaded.mediaId) {
          const previewUrl = URL.createObjectURL(file);
          setIssuePhotos((prev) => [
            ...prev,
            {
              mediaId: uploaded.mediaId!,
              previewUrl,
              fileName: file.name,
            },
          ]);
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tải ảnh sự cố lên"
      );
    } finally {
      setUploadingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleRemovePhoto(mediaId: string) {
    setIssuePhotos((prev) => {
      const target = prev.find((p) => p.mediaId === mediaId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.mediaId !== mediaId);
    });
  }

  const submitMut = useMutation({
    mutationFn: async (idempotencyKey: string) => {
      if (!effectiveAddressId) {
        throw new Error("Vui lòng chọn địa chỉ thực hiện");
      }
      if (!bookingWindow) {
        throw new Error("Vui lòng chọn khung giờ phù hợp");
      }
      const mediaIds = issuePhotos.map((p) => p.mediaId);

      if (needsQuote && selectedService) {
        const sr = await customerClientApi.createServiceRequest(
          {
            requestType: "PAID_REPAIR",
            serviceCategory: selectedService.category,
            serviceOfferingId: selectedService.id,
            priceType: "QUOTE_REQUIRED",
            requiresOnsiteSurvey: true,
            inspectionFee: selectedService.inspectionFee ?? 0,
            inspectionFeePolicy: selectedService.inspectionFeePolicy ?? "NO_FEE",
            deviceId: deviceId || null,
            preferredProviderId: selectedService.providerId || null,
            serviceAddressId: effectiveAddressId,
            preferredStart: bookingWindow.start,
            preferredEnd: bookingWindow.end,
            issueDescription: notes.trim() || null,
            issueMediaIds: mediaIds,
          },
          idempotencyKey
        );
        return { kind: "quote" as const, id: sr.id };
      }

      const bk = await customerClientApi.createBooking({
        serviceId,
        serviceAddressId: effectiveAddressId,
        preferredStart: bookingWindow.start,
        preferredEnd: bookingWindow.end,
        deviceId: deviceId || null,
        deviceType: selectedDevice?.deviceType ?? null,
        notes: notes.trim() || undefined,
        issueMediaIds: mediaIds.length > 0 ? mediaIds : undefined,
        clientRequestId: idempotencyKey,
      });
      return { kind: "booking" as const, id: bk.id };
    },
    onSuccess: (res) => {
      idempotencyRef.current = null;
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-service-requests"] });
      if (res.kind === "quote") {
        toast.success("Đã gửi yêu cầu báo giá thành công");
        router.push("/bookings?tab=quotes");
        return;
      }
      toast.success("Đặt lịch dịch vụ thành công");
      router.push(`/bookings/${encodeURIComponent(res.id)}`);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi yêu cầu đặt lịch"),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveAddressId) {
      toast.error("Vui lòng chọn địa chỉ thực hiện");
      return;
    }
    if (!bookingWindow) {
      toast.error("Vui lòng chọn khung giờ phù hợp");
      return;
    }
    const fingerprint = `${serviceId}:${effectiveAddressId}:${deviceId}:${bookingWindow.start}:${bookingWindow.end}:${notes.trim()}:${issuePhotos.map((p) => p.mediaId).join(",")}`;
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
      idempotencyRef.current = {
        fingerprint,
        key: `web-${needsQuote ? "sr" : "bk"}-${crypto.randomUUID()}`,
      };
    }
    submitMut.mutate(idempotencyRef.current.key);
  }

  const availStatus = availabilityQuery.data?.status?.toUpperCase();
  const availBlocked = availStatus === "UNAVAILABLE" || availStatus === "NOT_COVERED";

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/bookings"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại danh sách lịch hẹn
      </Link>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <form onSubmit={handleSubmit} className="space-y-5 lg:col-span-8">
          {/* 1. Address & Device */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="size-4 text-primary-text" aria-hidden="true" />
                1. Địa chỉ & Thiết bị
              </CardTitle>
              <CardDescription>
                Chọn địa chỉ thực hiện dịch vụ. Thiết bị gia đình là tùy chọn.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="bk-address">Địa chỉ thực hiện</Label>
                  <button
                    type="button"
                    onClick={() => setAddrDialogOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline cursor-pointer"
                  >
                    <Plus className="size-3" aria-hidden="true" />
                    Thêm địa chỉ
                  </button>
                </div>
                <NativeSelect
                  id="bk-address"
                  value={effectiveAddressId}
                  onChange={(e) => setAddressId(e.target.value)}
                >
                  <NativeSelectOption value="">Chọn địa chỉ</NativeSelectOption>
                  {addresses.map((a) => (
                    <NativeSelectOption key={a.id} value={a.id}>
                      {a.formattedAddress || a.label || a.id}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-device">Thiết bị cần xử lý (tùy chọn)</Label>
                <NativeSelect
                  id="bk-device"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                >
                  <NativeSelectOption value="">Không chọn thiết bị</NativeSelectOption>
                  {devices.map((d) => (
                    <NativeSelectOption key={d.id} value={d.id}>
                      {d.name || `${d.brand ?? ""} ${d.model ?? ""}`.trim()}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </CardContent>
          </Card>

          {/* 2. Time Slot Picker (Mobile parity) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-primary-text" aria-hidden="true" />
                2. Chọn thời gian mong muốn
              </CardTitle>
              <CardDescription>
                {needsQuote
                  ? "Chọn khung giờ nhanh hoặc chọn ngày bất kỳ (trong 30 ngày tới) và giờ bắt đầu khảo sát (khung 2 tiếng)."
                  : `Chọn khung giờ nhanh hoặc chọn ngày bất kỳ (trong 30 ngày tới) và giờ bắt đầu (dự kiến ${durationMinutes} phút).`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {BOOKING_PRESET_OPTIONS.map((preset) => {
                  const active = !useCustomSchedule && selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setUseCustomSchedule(false);
                        setSelectedPreset(preset.id);
                      }}
                      className={cn(
                        "rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                          : "border-border bg-surface text-foreground hover:bg-secondary"
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setUseCustomSchedule(true)}
                  className={cn(
                    "rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    useCustomSchedule
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : "border-border bg-surface text-foreground hover:bg-secondary"
                  )}
                >
                  Chọn ngày & giờ khác
                </button>
              </div>

              {useCustomSchedule ? (
                <div className="space-y-3 rounded-xl border border-border bg-surface-secondary p-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        Chọn ngày (tối đa {MAX_BOOKING_HORIZON_DAYS} ngày tới)
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Label
                          htmlFor="bk-custom-date"
                          className="text-xs text-muted-foreground"
                        >
                          Ngày khác:
                        </Label>
                        <Input
                          id="bk-custom-date"
                          type="date"
                          min={dateBounds.minIsoDate}
                          max={dateBounds.maxIsoDate}
                          value={customIsoDate}
                          onChange={(e) => {
                            if (e.target.value) {
                              setCustomIsoDate(e.target.value);
                              setCustomSlotLabel(null);
                            }
                          }}
                          className="h-8 w-36 bg-surface text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {upcomingDays.map((day) => {
                        const active = customIsoDate === day.isoDate;
                        return (
                          <button
                            key={day.isoDate}
                            type="button"
                            onClick={() => {
                              setCustomIsoDate(day.isoDate);
                              setCustomSlotLabel(null);
                            }}
                            className={cn(
                              "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-surface text-foreground hover:bg-secondary"
                            )}
                          >
                            {day.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {dayAvailabilityQuery.data?.operatingBounds?.earliestStart &&
                        dayAvailabilityQuery.data?.operatingBounds?.latestEnd
                          ? `Khung giờ trống (${dayAvailabilityQuery.data.operatingBounds.earliestStart}–${dayAvailabilityQuery.data.operatingBounds.latestEnd})`
                          : needsQuote
                            ? "Chọn giờ bắt đầu khảo sát (khung 2 tiếng)"
                            : "Chọn giờ bắt đầu (bước 30 phút)"}
                      </p>
                      {dayAvailabilityQuery.isFetching ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                          Đang tải lịch trống…
                        </span>
                      ) : null}
                    </div>
                    {isDayAvailabilityLoading ? (
                      <p className="text-xs text-muted-foreground">
                        Đang kiểm tra khung giờ trống trong ngày…
                      </p>
                    ) : dayAvailabilityQuery.data?.coverageMatched === false ? (
                      <p className="text-xs text-destructive">
                        Địa chỉ đã chọn hiện nằm ngoài khu vực phục vụ của dịch vụ này.
                      </p>
                    ) : customSlots.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                          {dayAvailabilityQuery.data?.operatingBounds == null &&
                          dayAvailabilityQuery.data
                            ? "Đơn vị chưa có ca làm việc khả dụng trong ngày đã chọn."
                            : "Ngày đã chọn hiện đã hết khung giờ trống. Vui lòng chọn ngày khác."}
                        </p>
                        {derivedDayAvailability?.nextAvailableIsoDate &&
                        derivedDayAvailability.nextAvailableIsoDate <=
                          dateBounds.maxIsoDate ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-auto max-w-full whitespace-normal py-1.5 text-left"
                            onClick={() => {
                              if (derivedDayAvailability.nextAvailableIsoDate) {
                                setCustomIsoDate(derivedDayAvailability.nextAvailableIsoDate);
                                setCustomSlotLabel(null);
                              }
                            }}
                          >
                            Chuyển sang ngày gần nhất còn trống (
                            {derivedDayAvailability.nextAvailableIsoDate.split("-").reverse().join("/")})
                          </Button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                        {customSlots.map((slot) => {
                          const active = effectiveCustomSlot?.label === slot.label;
                          return (
                            <button
                              key={slot.label}
                              type="button"
                              onClick={() => setCustomSlotLabel(slot.label)}
                              className={cn(
                                "rounded-lg border px-2 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer",
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-surface text-foreground hover:bg-secondary"
                              )}
                            >
                              {slot.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {bookingWindow ? (
                <p className="text-xs text-muted-foreground">
                  Khung giờ đã chọn:{" "}
                  <strong className="text-foreground tabular-nums">
                    {formatVnWindowLabel(bookingWindow)}
                  </strong>
                </p>
              ) : null}

              {/* Live Availability Preview banner */}
              {!needsQuote && availabilityQuery.isFetching ? (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-secondary px-3 py-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  Đang kiểm tra kỹ thuật viên sẵn sàng cho khung giờ này...
                </div>
              ) : !needsQuote && availabilityQuery.data ? (
                <Alert variant={availBlocked ? "destructive" : "default"}>
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs">
                    {availabilityQuery.data.messages && availabilityQuery.data.messages.length > 0
                      ? availabilityQuery.data.messages.join(" · ")
                      : availBlocked
                        ? "Khung giờ này hiện chưa có kỹ thuật viên phù hợp. Vui lòng chọn khung giờ khác."
                        : "Khung giờ khả dụng — hệ thống sẽ tự động điều phối kỹ thuật viên ngay khi bạn xác nhận."}
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          {/* 3. Issue Description & Photos */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4 text-primary-text" aria-hidden="true" />
                3. Mô tả tình trạng & Ảnh sự cố
              </CardTitle>
              <CardDescription>
                Mô tả triệu chứng và đính kèm tối đa {MAX_ISSUE_MEDIA} ảnh để kỹ thuật viên chuẩn bị đúng dụng cụ/linh kiện.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-notes">Mô tả chi tiết tình trạng</Label>
                <Textarea
                  id="bk-notes"
                  rows={4}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="VD: Máy lạnh chạy nhưng không mát, dàn lạnh rò nước khoảng 2 ngày nay..."
                />
                <p className="text-right text-[11px] text-muted-foreground tabular-nums">
                  {notes.length}/1000
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Label>Ảnh hiện trường ({issuePhotos.length}/{MAX_ISSUE_MEDIA})</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleSelectFiles(e.target.files)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingPhotos || issuePhotos.length >= MAX_ISSUE_MEDIA}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {uploadingPhotos ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="size-3.5" aria-hidden="true" />
                    )}
                    {uploadingPhotos ? "Đang tải ảnh..." : "Thêm ảnh sự cố"}
                  </Button>
                </div>

                {issuePhotos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                    {issuePhotos.map((photo) => (
                      <div
                        key={photo.mediaId}
                        className="group relative overflow-hidden rounded-lg border border-border bg-surface-secondary"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.previewUrl}
                          alt={photo.fileName}
                          className="h-24 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.mediaId)}
                          aria-label={`Xóa ảnh ${photo.fileName}`}
                          className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black cursor-pointer"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Button asChild type="button" variant="outline">
              <Link href="/bookings">Hủy</Link>
            </Button>
            <Button
              type="submit"
              disabled={
                submitMut.isPending ||
                uploadingPhotos ||
                !effectiveAddressId ||
                !bookingWindow ||
                availBlocked
              }
            >
              {submitMut.isPending
                ? "Đang gửi..."
                : needsQuote
                  ? "Gửi yêu cầu báo giá"
                  : "Xác nhận đặt lịch"}
            </Button>
          </div>
        </form>

        {/* Sticky Service Summary Sidebar */}
        <aside className="lg:sticky lg:top-24 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dịch vụ đã chọn</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {svcLoading ? (
                <Skeleton className="h-32 w-full rounded-lg" />
              ) : selectedService ? (
                <>
                  <MediaFrame
                    src={resolveServiceImage(selectedService)}
                    alt={selectedService.name}
                    aspect="16/10"
                    fit="cover"
                    kind="service"
                    className="rounded-lg border border-border"
                  />
                  <div>
                    <Badge variant="secondary" className="text-[11px]">
                      {needsQuote ? "Báo giá sau khảo sát" : "Giá cố định"}
                    </Badge>
                    <p className="mt-2 font-semibold text-foreground">
                      {selectedService.name}
                    </p>
                    {selectedService.providerName ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {selectedService.providerName}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5 border-t border-border-subtle pt-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Chi phí dự kiến</span>
                      <span className="font-bold text-primary-text tabular-nums">
                        {formatServicePrice(selectedService)}
                      </span>
                    </div>
                    {formatDurationMinutes(selectedService.estimatedDurationMinutes) ? (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Thời lượng</span>
                        <span className="font-medium text-foreground">
                          {formatDurationMinutes(selectedService.estimatedDurationMinutes)}
                        </span>
                      </div>
                    ) : null}
                    {formatInspectionFeePolicy(selectedService.inspectionFeePolicy) ? (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Phí khảo sát</span>
                        <span className="text-right font-medium text-foreground">
                          {formatInspectionFeePolicy(selectedService.inspectionFeePolicy)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Không tìm thấy thông tin dịch vụ.
                </p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <AddressFormDialog
        open={addrDialogOpen}
        onOpenChange={setAddrDialogOpen}
        onSaved={(saved) => setAddressId(saved.id)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Booking & Quote Request History Workspace                                  */
/* -------------------------------------------------------------------------- */

function BookingHistoryWorkspace({
  initialMode,
}: {
  initialMode: "bookings" | "quotes";
}) {
  const queryClient = useQueryClient();
  const [workspaceMode, setWorkspaceMode] = React.useState<"bookings" | "quotes">(
    initialMode
  );
  const [statusTab, setStatusTab] = React.useState<BookingStatusTab>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const { data: bookings = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-bookings"],
    queryFn: () => customerClientApi.listBookings(),
    refetchOnWindowFocus: true,
  });

  const {
    data: serviceRequests = [],
    isLoading: srLoading,
    refetch: refetchRequests,
  } = useQuery({
    queryKey: ["customer-service-requests"],
    queryFn: () => customerClientApi.listServiceRequests(),
    refetchOnWindowFocus: true,
  });

  const acceptMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      customerClientApi.acceptCompletion(id, version),
    onSuccess: () => {
      toast.success("Đã nghiệm thu hoàn tất dịch vụ");
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể nghiệm thu"),
  });

  const cancelMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      customerClientApi.cancelBooking(id, "Khách hàng hủy từ Web", version),
    onSuccess: () => {
      toast.success("Đã hủy lịch hẹn");
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể hủy lịch"),
  });

  const bookingCounts = React.useMemo(() => {
    const counts: Record<BookingStatusTab, number> = {
      ALL: bookings.length,
      ACTIVE: 0,
      PENDING_ACCEPTANCE: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const bk of bookings) {
      for (const t of BOOKING_TABS) {
        if (t.id !== "ALL" && matchesBookingTab(bk.status, t.id)) {
          counts[t.id] += 1;
        }
      }
    }
    return counts;
  }, [bookings]);

  const filteredBookings = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((bk) => {
      if (!matchesBookingTab(bk.status, statusTab)) return false;
      if (q) {
        const hay = [bk.bookingCode, bk.id, bk.serviceName, bk.providerName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, statusTab, searchQuery]);

  const hasBookingFilter = statusTab !== "ALL" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Top mode switcher: Lịch hẹn dịch vụ | Yêu cầu báo giá */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân loại hoạt động dịch vụ"
          className="inline-flex rounded-xl border border-border bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "bookings"}
            onClick={() => setWorkspaceMode("bookings")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              workspaceMode === "bookings"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <CalendarCheck className="size-3.5" aria-hidden="true" />
            Lịch hẹn ({bookings.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "quotes"}
            onClick={() => setWorkspaceMode("quotes")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              workspaceMode === "quotes"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <FileText className="size-3.5" aria-hidden="true" />
            Yêu cầu báo giá ({serviceRequests.length})
          </button>
        </div>

        <Button asChild size="sm">
          <Link href="/services">Đặt dịch vụ mới</Link>
        </Button>
      </div>

      {workspaceMode === "quotes" ? (
        <ServiceRequestsList
          requests={serviceRequests}
          isLoading={srLoading}
          onRefresh={() => void refetchRequests()}
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Lọc lịch hẹn theo trạng thái"
            className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5"
          >
            {BOOKING_TABS.map((tab) => {
              const active = statusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                      active ? "bg-white/20 text-white" : "bg-surface-secondary text-muted-foreground"
                    )}
                  >
                    {bookingCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã lịch hẹn, tên dịch vụ, nhà cung cấp..."
                className="bg-surface pl-9"
              />
            </div>
            <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw
                data-icon="inline-start"
                className={isFetching ? "animate-spin" : undefined}
              />
              Làm mới
            </Button>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : isError ? (
            <ErrorState
              title="Không thể tải lịch hẹn"
              message="Vui lòng thử lại."
              onRetry={() => refetch()}
            />
          ) : filteredBookings.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title={
                hasBookingFilter ? "Không có lịch hẹn phù hợp" : "Bạn chưa có lịch hẹn nào"
              }
              description={
                hasBookingFilter
                  ? "Thử đổi trạng thái lọc hoặc xóa từ khóa tìm kiếm."
                  : "Đặt dịch vụ sửa chữa, vệ sinh hoặc bảo trì tại nhà ngay."
              }
              action={
                hasBookingFilter ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setStatusTab("ALL");
                      setSearchQuery("");
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                ) : (
                  <Button asChild>
                    <Link href="/services">Khám phá dịch vụ</Link>
                  </Button>
                )
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {filteredBookings.map((bk) => {
                const price = bk.totalAmount ?? bk.quotedAmount ?? bk.quotedPrice;
                const hasArrived = (bk.workUpdates ?? []).some(
                  (w) => w.kind.toUpperCase() === "ARRIVED"
                );
                const canAccept = bk.status === "COMPLETED_PENDING_ACCEPTANCE";
                const canCancel =
                  ["REQUESTED", "ASSIGNED"].includes(bk.status) && !hasArrived;
                return (
                  <Card key={bk.id} className="transition-colors hover:border-primary/40">
                    <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            status={
                              bk.status === "REQUESTED" && bk.providerId
                                ? "Chờ đơn vị điều phối KTV"
                                : bk.status
                            }
                            domain="booking"
                          />
                          <span className="font-mono text-xs text-muted-foreground">
                            {bk.bookingCode || bk.id.slice(0, 8)}
                          </span>
                        </div>
                        <Link
                          href={`/bookings/${bk.id}`}
                          className="font-semibold text-foreground hover:text-primary-text"
                        >
                          {formatBookingServiceName(bk.serviceName ?? "") || "Dịch vụ HomeCare"}
                        </Link>
                        {bk.providerName ? (
                          <p className="text-xs text-muted-foreground">{bk.providerName}</p>
                        ) : null}
                        {bk.preferredStart ? (
                          <p className="text-xs text-muted-foreground">
                            Thời gian hẹn: {formatDateTime(bk.preferredStart)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {price != null && price > 0 ? (
                          <span className="mr-1 text-base font-bold text-primary-text tabular-nums">
                            {formatVnd(price)}
                          </span>
                        ) : null}
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/bookings/${bk.id}`}>Chi tiết</Link>
                        </Button>
                        {canAccept ? (
                          <Button
                            size="sm"
                            onClick={() => acceptMut.mutate({ id: bk.id, version: bk.version })}
                            disabled={acceptMut.isPending}
                          >
                            <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                            Nghiệm thu
                          </Button>
                        ) : null}
                        {canCancel ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive-text hover:text-destructive-text"
                            onClick={() => cancelMut.mutate({ id: bk.id, version: bk.version })}
                            disabled={cancelMut.isPending}
                          >
                            <XCircle data-icon="inline-start" aria-hidden="true" />
                            Hủy lịch
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ServiceRequestsList({
  requests,
  isLoading,
  onRefresh,
}: {
  requests: ServiceRequestSummary[];
  isLoading: boolean;
  onRefresh: () => void;
}) {
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Chưa có yêu cầu báo giá nào"
        description="Khi bạn đặt các dịch vụ cần khảo sát báo giá, danh sách yêu cầu và báo giá từ đối tác sẽ hiển thị tại đây."
        action={
          <Button asChild size="sm">
            <Link href="/services">Khám phá dịch vụ</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {requests.map((req) => {
        const expanded = expandedId === req.id;
        return (
          <Card key={req.id}>
            <CardContent className="space-y-3 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={req.status} />
                    <span className="font-mono text-xs text-muted-foreground">
                      #{req.id.slice(0, 8)}
                    </span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {resolveServiceCategoryName(req.serviceCategory)}
                  </p>
                  {req.preferredStart ? (
                    <p className="text-xs text-muted-foreground">
                      Khung giờ khảo sát: {formatDateTime(req.preferredStart)}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {req.repairBookingId ? (
                    <Button asChild size="sm">
                      <Link href={`/bookings/${req.repairBookingId}`}>
                        Xem lịch thi công
                      </Link>
                    </Button>
                  ) : null}
                  {req.diagnosticBookingId ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/bookings/${req.diagnosticBookingId}`}>
                        Lịch khảo sát
                      </Link>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setExpandedId(expanded ? null : req.id)}
                  >
                    {expanded ? "Ẩn báo giá" : "Xem báo giá"}
                  </Button>
                </div>
              </div>

              {expanded ? (
                <ServiceRequestQuotationsPanel
                  requestId={req.id}
                  onUpdated={onRefresh}
                />
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function ServiceRequestQuotationsPanel({
  requestId,
  onUpdated,
}: {
  requestId: string;
  onUpdated: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: quotations = [], isLoading, refetch } = useQuery({
    queryKey: ["service-request-quotations", requestId],
    queryFn: () => customerClientApi.listServiceRequestQuotations(requestId),
  });

  const [repairIsoDate, setRepairIsoDate] = React.useState<string>(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [repairHour, setRepairHour] = React.useState<string>("09:00");

  const acceptQuoteMut = useMutation({
    mutationFn: ({ quoteId, version }: { quoteId: string; version: number }) => {
      const repairStart = `${repairIsoDate}T${repairHour}:00+07:00`;
      const [hh, mm] = repairHour.split(":").map(Number);
      const endHour = String(Math.min(23, (hh || 9) + 2)).padStart(2, "0");
      const repairEnd = `${repairIsoDate}T${endHour}:${String(mm || 0).padStart(2, "0")}:00+07:00`;
      return customerClientApi.acceptServiceRequestQuotation(
        requestId,
        quoteId,
        { version, repairStart, repairEnd },
        `web-acc-quote-${quoteId}-${version}`
      );
    },
    onSuccess: (accepted) => {
      toast.success("Đã chấp nhận báo giá");
      void refetch();
      onUpdated();
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
      if (accepted.repairBookingId) {
        router.push(`/bookings/${accepted.repairBookingId}`);
      }
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể chấp nhận báo giá"),
  });

  const rejectQuoteMut = useMutation({
    mutationFn: (quoteId: string) =>
      customerClientApi.rejectServiceRequestQuotation(
        requestId,
        quoteId,
        "Khách hàng từ chối báo giá từ Web"
      ),
    onSuccess: () => {
      toast.success("Đã từ chối báo giá");
      void refetch();
      onUpdated();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể từ chối báo giá"),
  });

  if (isLoading) {
    return <Skeleton className="h-20 w-full rounded-lg" />;
  }

  if (quotations.length === 0) {
    return (
      <p className="rounded-lg bg-surface-secondary px-3.5 py-2.5 text-xs text-muted-foreground">
        Đối tác chưa gửi báo giá cho yêu cầu này.
      </p>
    );
  }

  return (
    <div className="space-y-2.5 border-t border-border-subtle pt-3">
      {quotations.map((q) => (
        <div
          key={q.id}
          className="space-y-2.5 rounded-lg border border-border-subtle bg-surface-secondary p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusBadge status={q.status} />
              <span className="font-semibold text-foreground">
                Báo giá v{q.version}
              </span>
            </div>
            <span className="text-sm font-bold text-primary-text tabular-nums">
              {formatVnd(q.totalDueAfterCredit)}
            </span>
          </div>

          {q.items && q.items.length > 0 ? (
            <ul className="space-y-1 text-muted-foreground">
              {q.items.map((item, idx) => (
                <li key={item.id ?? idx} className="flex justify-between gap-2">
                  <span>
                    {item.description} × {item.quantity}
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatVnd(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          {q.notes ? <p className="text-muted-foreground">Ghi chú: {q.notes}</p> : null}

          {q.status === "SENT" ? (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-background p-2">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Lịch sửa chữa dự kiến:
                </span>
                <Input
                  type="date"
                  aria-label="Ngày sửa chữa"
                  value={repairIsoDate}
                  onChange={(e) => e.target.value && setRepairIsoDate(e.target.value)}
                  className="h-7 w-36 text-xs"
                />
                <Input
                  type="time"
                  aria-label="Giờ bắt đầu sửa chữa"
                  value={repairHour}
                  onChange={(e) => e.target.value && setRepairHour(e.target.value)}
                  className="h-7 w-28 text-xs"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={rejectQuoteMut.isPending}
                  onClick={() => rejectQuoteMut.mutate(q.id)}
                  className="h-8 text-xs text-destructive-text hover:text-destructive-text"
                >
                  Từ chối
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={acceptQuoteMut.isPending}
                  onClick={() =>
                    acceptQuoteMut.mutate({ quoteId: q.id, version: q.version })
                  }
                  className="h-8 text-xs"
                >
                  Chấp nhận báo giá
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
