"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ImagePlus, PauseCircle, Play, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { technicianClientApi } from "@/features/technician/api/technician.http";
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

  function onTransitionSuccess(message: string) {
    toast.success(message);
    setReasonNote("");
    setWorkSummary("");
    void queryClient.invalidateQueries({ queryKey: ["technician-job", jobId] });
    void queryClient.invalidateQueries({ queryKey: ["technician-jobs"] });
  }

  function onTransitionError(err: unknown) {
    toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái công việc");
  }

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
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
    mutationFn: () => technicianClientApi.acceptOffer(jobId, job?.version),
    onSuccess: () => onTransitionSuccess("Đã nhận công việc"),
    onError: onTransitionError,
  });

  const declineOfferMut = useMutation({
    mutationFn: () =>
      technicianClientApi.declineOffer(
        jobId,
        reasonNote.trim() || "Kỹ thuật viên từ chối từ Web",
        job?.version
      ),
    onSuccess: () => onTransitionSuccess("Đã từ chối đề nghị công việc"),
    onError: onTransitionError,
  });

  const startWorkMut = useMutation({
    mutationFn: () =>
      technicianClientApi.createWorkUpdate(
        jobId,
        { kind: "STARTED", note: reasonNote.trim() || "Bắt đầu thực hiện công việc từ Web" },
        job?.version
      ),
    onSuccess: () => onTransitionSuccess("Đã bắt đầu làm việc"),
    onError: onTransitionError,
  });

  const waitPartsMut = useMutation({
    mutationFn: () => {
      if (!reasonNote.trim()) {
        throw new Error("Vui lòng nhập lý do chờ linh kiện");
      }
      return technicianClientApi.markWaitingForParts(jobId, reasonNote.trim(), job?.version);
    },
    onSuccess: () => onTransitionSuccess("Đã chuyển sang trạng thái chờ linh kiện"),
    onError: onTransitionError,
  });

  const resumePartsMut = useMutation({
    mutationFn: () =>
      technicianClientApi.resumeFromParts(jobId, reasonNote.trim() || undefined, job?.version),
    onSuccess: () => onTransitionSuccess("Đã tiếp tục thực hiện công việc"),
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
    onSuccess: () => {
      setUploadedEvidence([]);
      onTransitionSuccess("Đã gửi hoàn tất để khách hàng nghiệm thu");
    },
    onError: onTransitionError,
  });

  const isBusy =
    uploadMut.isPending ||
    acceptOfferMut.isPending ||
    declineOfferMut.isPending ||
    startWorkMut.isPending ||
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

  // Matches BookingLifecycleService.java state machine:
  // ASSIGNED + non-COMMITTED assignment -> accept/decline offer
  // ASSIGNED + COMMITTED -> start work (work-updates kind=STARTED)
  // IN_PROGRESS -> upload work-evidence + complete OR waiting-for-parts
  // WAITING_FOR_PARTS -> resume-from-parts
  const isCommitted = job.assignmentStatus === "COMMITTED";
  const canAcceptOrDecline =
    (job.status === "ASSIGNED" && !isCommitted) ||
    ["OFFERED", "PENDING"].includes(job.assignmentStatus ?? "");
  const canStartWork = job.status === "ASSIGNED" && isCommitted;
  const canWaitOrComplete = job.status === "IN_PROGRESS";
  const canResumeParts = job.status === "WAITING_FOR_PARTS";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={job.status} domain="booking" />
              {job.assignmentStatus ? (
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

      {canAcceptOrDecline || canStartWork || canWaitOrComplete || canResumeParts ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cập nhật trạng thái</CardTitle>
            <CardDescription>
              Chỉ hiển thị các thao tác hợp lệ theo trạng thái công việc và phân công hiện tại.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tech-reason">Ghi chú / Lý do (dùng cho từ chối hoặc chờ linh kiện)</Label>
              <Input
                id="tech-reason"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="VD: Đang chờ tụ Daikin 35uF từ kho..."
              />
            </div>

            {canWaitOrComplete ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="tech-evidence">Ảnh bằng chứng nghiệm thu (bắt buộc ≥ 1 ảnh)</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      id="tech-evidence"
                      type="file"
                      accept="image/*"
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
              {canAcceptOrDecline ? (
                <>
                  <Button onClick={() => acceptOfferMut.mutate()} disabled={isBusy}>
                    <CheckCircle2 data-icon="inline-start" />
                    Nhận việc
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => declineOfferMut.mutate()}
                    disabled={isBusy}
                  >
                    <XCircle data-icon="inline-start" />
                    Từ chối
                  </Button>
                </>
              ) : null}

              {canStartWork ? (
                <Button onClick={() => startWorkMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Bắt đầu làm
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
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-xs text-muted-foreground">
          Không có thao tác chuyển trạng thái nào khả dụng ở trạng thái hiện tại ({job.status}
          {job.assignmentStatus ? ` / ${job.assignmentStatus}` : ""}).
        </p>
      )}

      <div>
        <Button asChild size="sm" variant="outline">
          <Link href="/technician">← Quay lại danh sách công việc</Link>
        </Button>
      </div>
    </div>
  );
}
