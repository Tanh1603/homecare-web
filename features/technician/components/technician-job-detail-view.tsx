"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  ImagePlus,
  MapPin,
  PauseCircle,
  Phone,
  Play,
  RefreshCw,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatDeviceType } from "@/features/storefront/lib/catalog-format";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  technicianClientApi,
  type TechnicianBookingSummary,
} from "@/features/technician/api/technician.http";
import { formatDateTime } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";

interface UploadedEvidence {
  id: string;
  name: string;
  previewUrl: string;
}

export function TechnicianJobDetailView({ jobId }: { jobId: string }) {
  const queryClient = useQueryClient();
  const [reasonNote, setReasonNote] = React.useState("");
  const [workSummary, setWorkSummary] = React.useState("");
  const [uploadedEvidence, setUploadedEvidence] = React.useState<UploadedEvidence[]>([]);

  const { data: job, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-job", jobId],
    queryFn: () => technicianClientApi.getJob(jobId),
    refetchOnWindowFocus: true,
  });

  function onTransitionSuccess(message: string, updated?: TechnicianBookingSummary) {
    toast.success(message);
    setReasonNote("");
    setWorkSummary("");
    if (updated) {
      queryClient.setQueryData(["technician-job", jobId], updated);
    }
    void queryClient.invalidateQueries({ queryKey: ["technician-job", jobId] });
    void queryClient.invalidateQueries({ queryKey: ["technician-jobs"] });
  }

  function onTransitionError(err: unknown) {
    if (err instanceof GatewayApiError && (err.status === 412 || err.status === 428)) {
      void queryClient.invalidateQueries({ queryKey: ["technician-job", jobId] });
      toast.error("Dữ liệu công việc vừa thay đổi, hệ thống đã tải lại phiên bản mới nhất. Vui lòng thử lại.");
      return;
    }
    toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái công việc");
  }

  const ALLOWED_EVIDENCE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
  const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      if (!ALLOWED_EVIDENCE_TYPES.has(file.type.toLowerCase())) {
        throw new Error("Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WebP.");
      }
      if (file.size <= 0 || file.size > MAX_EVIDENCE_BYTES) {
        throw new Error("Dung lượng ảnh bằng chứng phải nhỏ hơn hoặc bằng 5 MB.");
      }
      const res = await technicianClientApi.uploadWorkEvidence(jobId, file);
      return {
        id: res.id,
        name: file.name,
        previewUrl: res.signedUrl || URL.createObjectURL(file),
      };
    },
    onSuccess: (item) => {
      setUploadedEvidence((prev) => [...prev, item]);
      toast.success("Đã tải lên ảnh bằng chứng công việc");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể tải lên ảnh bằng chứng"),
  });

  const acceptOfferMut = useMutation({
    mutationFn: () =>
      technicianClientApi.acceptOffer(jobId, job?.version, job?.assignmentGeneration),
    onSuccess: (updated) => onTransitionSuccess("Đã nhận công việc", updated),
    onError: onTransitionError,
  });

  const declineOfferMut = useMutation({
    mutationFn: () =>
      technicianClientApi.declineOffer(
        jobId,
        reasonNote.trim() || "Kỹ thuật viên từ chối/trả ca từ Web",
        job?.version,
        job?.assignmentGeneration
      ),
    onSuccess: (updated) => onTransitionSuccess("Đã từ chối / trả ca thành công", updated),
    onError: onTransitionError,
  });

  const arriveMut = useMutation({
    mutationFn: () =>
      technicianClientApi.createWorkUpdate(
        jobId,
        { kind: "ARRIVED", note: reasonNote.trim() || "Kỹ thuật viên đã đến địa chỉ khách hàng" },
        job?.version
      ),
    onSuccess: (updated) => onTransitionSuccess("Đã xác nhận đến nơi", updated),
    onError: onTransitionError,
  });

  const diagnoseMut = useMutation({
    mutationFn: () => {
      if (!reasonNote.trim()) {
        throw new Error("Vui lòng nhập ghi chú kết quả khảo sát trước khi hoàn tất");
      }
      return technicianClientApi.createWorkUpdate(
        jobId,
        { kind: "DIAGNOSED", note: reasonNote.trim() },
        job?.version
      );
    },
    onSuccess: (updated) => onTransitionSuccess("Đã lưu kết quả khảo sát", updated),
    onError: onTransitionError,
  });

  const startWorkMut = useMutation({
    mutationFn: () =>
      technicianClientApi.createWorkUpdate(
        jobId,
        { kind: "STARTED", note: reasonNote.trim() || "Bắt đầu thực hiện công việc từ Web" },
        job?.version
      ),
    onSuccess: (updated) => onTransitionSuccess("Đã bắt đầu làm việc", updated),
    onError: onTransitionError,
  });

  const startReworkMut = useMutation({
    mutationFn: () => technicianClientApi.startRework(jobId, job?.version),
    onSuccess: (updated) => onTransitionSuccess("Đã bắt đầu làm lại theo yêu cầu sửa lại", updated),
    onError: onTransitionError,
  });

  const waitPartsMut = useMutation({
    mutationFn: () => {
      if (!reasonNote.trim()) {
        throw new Error("Vui lòng nhập lý do chờ linh kiện");
      }
      return technicianClientApi.markWaitingForParts(jobId, reasonNote.trim(), job?.version);
    },
    onSuccess: (updated) => onTransitionSuccess("Đã chuyển sang trạng thái chờ linh kiện", updated),
    onError: onTransitionError,
  });

  const resumePartsMut = useMutation({
    mutationFn: () =>
      technicianClientApi.resumeFromParts(jobId, reasonNote.trim() || undefined, job?.version),
    onSuccess: (updated) => onTransitionSuccess("Đã tiếp tục thực hiện công việc", updated),
    onError: onTransitionError,
  });

  const completeMut = useMutation({
    mutationFn: () => {
      if (!workSummary.trim()) {
        throw new Error("Vui lòng nhập tóm tắt công việc đã hoàn thành");
      }
      if (uploadedEvidence.length === 0) {
        throw new Error("Vui lòng tải lên ít nhất 1 ảnh nghiệm thu trước khi gửi hoàn tất");
      }
      return technicianClientApi.submitCompletion(
        jobId,
        workSummary.trim(),
        uploadedEvidence.map((e) => e.id),
        job?.version
      );
    },
    onSuccess: (updated) => {
      setUploadedEvidence([]);
      onTransitionSuccess("Đã gửi hoàn tất để khách hàng nghiệm thu", updated);
    },
    onError: onTransitionError,
  });

  const isBusy =
    uploadMut.isPending ||
    acceptOfferMut.isPending ||
    declineOfferMut.isPending ||
    arriveMut.isPending ||
    diagnoseMut.isPending ||
    startWorkMut.isPending ||
    startReworkMut.isPending ||
    waitPartsMut.isPending ||
    resumePartsMut.isPending ||
    completeMut.isPending;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !job) {
    return (
      <ErrorState
        title="Không tìm thấy công việc"
        message="Công việc không tồn tại hoặc bạn không có quyền truy cập."
        onRetry={() => refetch()}
      />
    );
  }

  // Matches BookingLifecycleService.java & BookingExecutionService.java state machine:
  // PLANNED -> tentative; offer opens 24h before preferredStart (no accept/decline allowed yet)
  // OFFERED -> accept / decline offer
  // COMMITTED + ASSIGNED (pre-arrival) -> release shift (offer-decline) + arrive / start
  // DIAGNOSTIC purpose -> ARRIVED -> DIAGNOSED only (never STARTED / WAITING_FOR_PARTS / complete)
  // REVISION_REQUESTED -> start-rework
  const isCommitted = job.assignmentStatus === "COMMITTED";
  const isPlanned = job.status === "ASSIGNED" && job.assignmentStatus === "PLANNED";
  const isDiagnostic = job.purpose === "DIAGNOSTIC";
  const hasArrived = (job.workUpdates ?? []).some((w) => w.kind.toUpperCase() === "ARRIVED");
  const hasDiagnosed = (job.workUpdates ?? []).some((w) => w.kind.toUpperCase() === "DIAGNOSED");

  const canAcceptOffer = job.status === "ASSIGNED" && job.assignmentStatus === "OFFERED";
  const canDeclineOrRelease =
    job.status === "ASSIGNED" &&
    (job.assignmentStatus === "OFFERED" || (isCommitted && !hasArrived));
  const canArriveDiagnostic =
    isDiagnostic && isCommitted && ["ASSIGNED", "IN_PROGRESS"].includes(job.status) && !hasArrived;
  const canCompleteDiagnostic =
    isDiagnostic &&
    isCommitted &&
    ["ASSIGNED", "IN_PROGRESS"].includes(job.status) &&
    hasArrived &&
    !hasDiagnosed;
  const canArriveRepair = !isDiagnostic && job.status === "ASSIGNED" && isCommitted && !hasArrived;
  const canStartWork = !isDiagnostic && job.status === "ASSIGNED" && isCommitted;
  const canWaitOrComplete = !isDiagnostic && job.status === "IN_PROGRESS";
  const canResumeParts = !isDiagnostic && job.status === "WAITING_FOR_PARTS";
  const canStartRework = !isDiagnostic && job.status === "REVISION_REQUESTED";
  const hasAnyAction =
    canAcceptOffer ||
    canDeclineOrRelease ||
    canArriveDiagnostic ||
    canCompleteDiagnostic ||
    canArriveRepair ||
    canStartWork ||
    canWaitOrComplete ||
    canResumeParts ||
    canStartRework;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={job.status} domain="booking" />
              {job.assignmentStatus &&
              !(
                job.assignmentStatus === "UNASSIGNED" &&
                ["COMPLETED", "ACCEPTED", "CANCELLED"].includes(job.status)
              ) ? (
                <StatusBadge status={job.assignmentStatus} />
              ) : null}
              <span className="font-mono text-xs text-muted-foreground">
                {job.bookingCode || job.id}
              </span>
            </div>
            <h2 className="text-lg font-bold">{job.serviceName || "Công việc HomeCare"}</h2>
            <p className="text-xs text-muted-foreground">
              Hẹn:{" "}
              {job.preferredStart
                ? formatDateTime(job.preferredStart)
                : "Chưa xếp giờ"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
            Làm mới
          </Button>
        </CardContent>
      </Card>

      {/* Field operational info: address, contact, device */}
      {(() => {
        const snap = job.addressSnapshot;
        const formattedAddress =
          snap?.formattedAddress ||
          [snap?.addressLine, snap?.wardName, snap?.provinceName].filter(Boolean).join(", ") ||
          job.address ||
          null;
        const mapsUrl =
          snap?.latitude != null && snap?.longitude != null
            ? `https://www.google.com/maps/search/?api=1&query=${snap.latitude},${snap.longitude}`
            : formattedAddress
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formattedAddress)}`
              : null;
        const customerName = snap?.recipientName || job.requesterName || null;
        const customerPhone = snap?.phoneNumber || null;

        return (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Thông tin hiện trường</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <MapPin className="size-3.5 text-primary-text" aria-hidden="true" />
                  Địa chỉ thi công
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">
                    {formattedAddress || "Chưa có địa chỉ chi tiết"}
                  </p>
                  {mapsUrl ? (
                    <Button asChild size="sm" variant="outline" className="gap-1.5">
                      <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                        Mở Google Maps
                      </a>
                    </Button>
                  ) : null}
                </div>
              </div>

              {customerName ? (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <User className="size-3.5" aria-hidden="true" />
                    Khách hàng
                  </p>
                  <p className="text-sm font-medium text-foreground">{customerName}</p>
                </div>
              ) : null}

              {customerPhone ? (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Phone className="size-3.5" aria-hidden="true" />
                    Điện thoại liên hệ
                  </p>
                  <a
                    href={`tel:${customerPhone}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
                  >
                    {customerPhone}
                  </a>
                </div>
              ) : null}

              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden="true" />
                  Khung giờ hẹn
                </p>
                <p className="text-sm text-foreground">
                  {job.preferredStart ? formatDateTime(job.preferredStart) : "Chưa xếp giờ"}
                  {job.preferredEnd ? ` — ${formatDateTime(job.preferredEnd)}` : ""}
                </p>
              </div>

              {job.deviceType ? (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Cpu className="size-3.5" aria-hidden="true" />
                    Thiết bị
                  </p>
                  <p className="text-sm text-foreground">
                    {formatDeviceType(job.deviceType) || job.deviceType}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })()}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mô tả yêu cầu</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {job.notes || "Khách hàng không để lại ghi chú bổ sung."}
          </p>
        </CardContent>
      </Card>

      {job.workUpdates && job.workUpdates.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nhật ký thi công</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {job.workUpdates.map((wu) => (
              <div key={wu.id} className="rounded-lg border border-border-subtle p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <StatusBadge status={wu.kind} />
                  {wu.createdAt ? (
                    <span className="text-muted-foreground">{formatDateTime(wu.createdAt)}</span>
                  ) : null}
                </div>
                {wu.note ? <p className="mt-1.5 text-muted-foreground">{wu.note}</p> : null}
                {wu.evidence && wu.evidence.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {wu.evidence.map((ev) =>
                      ev.signedUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={ev.id}
                          src={ev.signedUrl}
                          alt="Ảnh minh chứng thi công"
                          loading="lazy"
                          className="h-20 w-24 rounded-md border border-border object-cover"
                        />
                      ) : null
                    )}
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {isPlanned ? (
        <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20">
          <CardContent className="py-4 text-sm text-amber-900 dark:text-amber-200">
            Phân công đang ở trạng thái <strong>dự kiến (chờ gửi lời mời)</strong>. Hệ thống sẽ tự động mở nút nhận/từ chối ca trong vòng 24 giờ trước giờ hẹn; nếu cần điều chỉnh sớm hơn, vui lòng liên hệ điều phối viên của tổ chức.
          </CardContent>
        </Card>
      ) : null}

      {hasAnyAction ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isDiagnostic ? "Cập nhật lịch khảo sát / báo giá" : "Cập nhật trạng thái"}
            </CardTitle>
            <CardDescription>
              {isDiagnostic
                ? "Lịch khảo sát chỉ thực hiện xác nhận đã đến nơi và lưu kết quả khảo sát (không dùng thao tác sửa chữa)."
                : "Chỉ hiển thị các thao tác hợp lệ theo trạng thái công việc và phân công hiện tại."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tech-reason">
                {canCompleteDiagnostic
                  ? "Kết quả khảo sát (bắt buộc)"
                  : "Ghi chú / Lý do (dùng cho từ chối, trả ca hoặc chờ linh kiện)"}
              </Label>
              <Input
                id="tech-reason"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder={
                  canCompleteDiagnostic
                    ? "VD: Kiểm tra tụ đề hỏng, đề xuất thay tụ 35uF và vệ sinh dàn nóng..."
                    : "VD: Đang chờ tụ Daikin 35uF từ kho..."
                }
              />
            </div>

            {canWaitOrComplete ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="tech-evidence">
                    Ảnh bằng chứng nghiệm thu (bắt buộc ≥ 1 ảnh, JPEG/PNG/WebP ≤ 5 MB)
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      id="tech-evidence"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={isBusy}
                      className="max-w-xs"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          uploadMut.mutate(file);
                          e.target.value = "";
                        }
                      }}
                    />
                    {uploadMut.isPending ? (
                      <span className="text-xs text-muted-foreground">Đang tải ảnh lên...</span>
                    ) : null}
                  </div>
                  {uploadedEvidence.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {uploadedEvidence.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
                        >
                          <ImagePlus className="size-3.5 text-primary" aria-hidden="true" />
                          <span className="max-w-36 truncate">{ev.name}</span>
                          <button
                            type="button"
                            className="text-destructive hover:underline"
                            onClick={() =>
                              setUploadedEvidence((prev) => prev.filter((item) => item.id !== ev.id))
                            }
                          >
                            Xóa
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tech-summary">Tóm tắt hoàn thành (bắt buộc khi gửi nghiệm thu)</Label>
                  <Input
                    id="tech-summary"
                    value={workSummary}
                    onChange={(e) => setWorkSummary(e.target.value)}
                    placeholder="VD: Đã vệ sinh và thay tụ điều hòa, chạy kiểm tra ổn định..."
                  />
                </div>
              </>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              {canAcceptOffer ? (
                <Button onClick={() => acceptOfferMut.mutate()} disabled={isBusy}>
                  <CheckCircle2 data-icon="inline-start" />
                  Nhận việc
                </Button>
              ) : null}

              {canArriveDiagnostic ? (
                <Button onClick={() => arriveMut.mutate()} disabled={isBusy}>
                  <CheckCircle2 data-icon="inline-start" />
                  Xác nhận đã đến nơi
                </Button>
              ) : null}

              {canCompleteDiagnostic ? (
                <Button
                  onClick={() => diagnoseMut.mutate()}
                  disabled={isBusy || !reasonNote.trim()}
                >
                  <CheckCircle2 data-icon="inline-start" />
                  Hoàn tất khảo sát
                </Button>
              ) : null}

              {canArriveRepair ? (
                <Button variant="outline" onClick={() => arriveMut.mutate()} disabled={isBusy}>
                  <CheckCircle2 data-icon="inline-start" />
                  Xác nhận đã đến nơi
                </Button>
              ) : null}

              {canStartWork ? (
                <Button onClick={() => startWorkMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Bắt đầu làm
                </Button>
              ) : null}

              {canStartRework ? (
                <Button onClick={() => startReworkMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Bắt đầu làm lại
                </Button>
              ) : null}

              {canWaitOrComplete ? (
                <>
                  <Button
                    onClick={() => completeMut.mutate()}
                    disabled={isBusy || uploadedEvidence.length === 0 || !workSummary.trim()}
                  >
                    <CheckCircle2 data-icon="inline-start" />
                    Gửi hoàn tất nghiệm thu
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => waitPartsMut.mutate()}
                    disabled={isBusy}
                  >
                    <PauseCircle data-icon="inline-start" />
                    Chờ linh kiện
                  </Button>
                </>
              ) : null}

              {canResumeParts ? (
                <Button onClick={() => resumePartsMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Tiếp tục làm
                </Button>
              ) : null}

              {canDeclineOrRelease ? (
                <Button
                  variant="outline"
                  onClick={() => declineOfferMut.mutate()}
                  disabled={isBusy}
                >
                  <XCircle data-icon="inline-start" />
                  {isCommitted ? "Hủy nhận ca / Trả ca" : "Từ chối"}
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : !isPlanned ? (
        <p className="text-xs text-muted-foreground">
          Không có thao tác chuyển trạng thái nào khả dụng ở trạng thái hiện tại.
        </p>
      ) : null}

      <div>
        <Button asChild size="sm" variant="outline">
          <Link href="/technician">← Quay lại danh sách công việc</Link>
        </Button>
      </div>
    </div>
  );
}
