"use client";

import * as React from "react";
import { RotateCcw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  cancelMediaUpload,
  isUploadAbortError,
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
  uploadFileViaPresignedUrl,
  uploadMediaFile,
  type MediaPurpose,
  type MediaScope,
  type UploadedMediaRef,
} from "@/shared/api/media-upload";
import { Button } from "@/shared/ui/button";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";
import { Progress } from "@/shared/ui/progress";

const DEFAULT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

interface UploadTask {
  id: string;
  fileKey: string;
  file: File;
  previewUrl?: string;
  progress: number;
  status: "uploading" | "error";
  error?: string;
  controller: AbortController;
}

function getFileSignature(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function createBlobUrl(file: File): string | undefined {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return undefined;
  }
  return URL.createObjectURL(file);
}

function revokeBlobUrl(url?: string): void {
  if (!url) return;
  if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") {
    return;
  }
  URL.revokeObjectURL(url);
}

export interface FileUploaderProps {
  value: string;
  onChange: (nextValue: string) => void;
  purpose?: MediaPurpose;
  presignUrl?: string;
  uploadFile?: (
    file: File,
    options?: { signal?: AbortSignal; onProgress?: (percentage: number) => void }
  ) => Promise<UploadedMediaRef>;
  organizationId?: string;
  documentType?: string;
  scope?: MediaScope;
  hint?: string;
  accept?: string;
  allowedMimeTypes?: string[];
  maxSizeMb?: number;
  maxFiles?: number;
  multiple?: boolean;
  cancelOnRemove?: boolean;
  inputLabel?: string;
  buttonLabel?: string;
  formatLabel?: string;
  disabled?: boolean;
  error?: string;
  showFileList?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  onAuthRequired?: () => void;
}

export function FileUploader({
  value,
  onChange,
  purpose,
  presignUrl,
  uploadFile,
  organizationId,
  documentType = "MEDIA",
  scope = "personal",
  hint,
  accept = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp",
  allowedMimeTypes = DEFAULT_MIME_TYPES,
  maxSizeMb = 10,
  maxFiles,
  multiple = true,
  cancelOnRemove = true,
  inputLabel = "Chọn tệp tải lên",
  buttonLabel = "Tải tệp lên",
  formatLabel = `PDF, JPG, PNG, WEBP · Tối đa ${maxSizeMb}MB/tệp`,
  disabled,
  error,
  showFileList = true,
  onUploadingChange,
  onAuthRequired,
}: FileUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mounted = React.useRef(true);
  const localUrls = React.useRef(new Map<string, string>());
  const taskPreviewUrls = React.useRef(new Map<string, string>());
  const activeControllers = React.useRef(new Map<string, AbortController>());
  const sessionMediaIds = React.useRef(new Set<string>());
  const [localUrlsByKey, setLocalUrlsByKey] =
    React.useState<ReadonlyMap<string, string>>();
  const [tasks, setTasks] = React.useState<UploadTask[]>([]);
  const items = React.useMemo(() => parseUploadedMediaRefs(value), [value]);
  const itemsRef = React.useRef(items);
  const tasksRef = React.useRef(tasks);
  const onUploadingChangeRef = React.useRef(onUploadingChange);
  const wasUploading = React.useRef(false);
  const maxBytes = maxSizeMb * 1024 * 1024;

  React.useEffect(() => {
    itemsRef.current = items;
    tasksRef.current = tasks;
    onUploadingChangeRef.current = onUploadingChange;
  }, [items, tasks, onUploadingChange]);

  const uploading = tasks.some((task) => task.status === "uploading");
  const totalProgress = React.useMemo(() => {
    const active = tasks.filter((task) => task.status === "uploading");
    if (active.length === 0) return 0;
    return Math.round(
      active.reduce((sum, task) => sum + task.progress, 0) / active.length
    );
  }, [tasks]);

  React.useEffect(() => {
    if (wasUploading.current !== uploading) {
      wasUploading.current = uploading;
      onUploadingChangeRef.current?.(uploading);
    }
  }, [uploading]);

  React.useEffect(() => {
    mounted.current = true;
    const urls = localUrls.current;
    const previewUrls = taskPreviewUrls.current;
    const controllers = activeControllers.current;
    return () => {
      mounted.current = false;
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
      for (const url of urls.values()) revokeBlobUrl(url);
      urls.clear();
      for (const url of previewUrls.values()) revokeBlobUrl(url);
      previewUrls.clear();
      if (wasUploading.current) {
        wasUploading.current = false;
        onUploadingChangeRef.current?.(false);
      }
    };
  }, []);

  function revokeTaskPreview(taskId: string) {
    const url = taskPreviewUrls.current.get(taskId);
    if (url) {
      revokeBlobUrl(url);
      taskPreviewUrls.current.delete(taskId);
    }
  }

  function runSingleUpload(
    file: File,
    controller: AbortController,
    onProgress: (percentage: number) => void
  ): Promise<UploadedMediaRef> {
    if (uploadFile) {
      const promise =
        uploadFile.length > 1
          ? uploadFile(file, { signal: controller.signal, onProgress })
          : uploadFile(file);
      return promise.then((result) => {
        onProgress(100);
        return result;
      });
    }
    if (purpose) {
      return uploadMediaFile({
        purpose,
        file,
        documentType,
        organizationId,
        scope,
        signal: controller.signal,
        onProgress,
      });
    }
    if (!presignUrl) {
      return Promise.reject(
        new Error("Thiếu cấu hình purpose hoặc presignUrl cho FileUploader.")
      );
    }
    return uploadFileViaPresignedUrl({
      presignUrl,
      file,
      documentType,
      scope,
      signal: controller.signal,
      onProgress,
    });
  }

  async function processTasks(batch: UploadTask[]) {
    const results = await Promise.allSettled(
      batch.map(async (task) => {
        try {
          const uploaded = await runSingleUpload(
            task.file,
            task.controller,
            (percentage) => {
              if (!mounted.current) return;
              setTasks((prev) =>
                prev.map((current) =>
                  current.id === task.id
                    ? { ...current, progress: percentage }
                    : current
                )
              );
            }
          );
          if (!mounted.current) {
            if (uploaded.mediaId) {
              void cancelMediaUpload(uploaded.mediaId, { scope, organizationId });
            }
            return { status: "aborted" as const, task };
          }
          return { status: "fulfilled" as const, task, uploaded };
        } catch (err) {
          if (task.controller.signal.aborted || isUploadAbortError(err)) {
            return { status: "aborted" as const, task };
          }
          if (err instanceof GatewayApiError && err.status === 401) {
            onAuthRequired?.();
          }
          const message =
            err instanceof GatewayApiError && err.status === 401
              ? "Vui lòng đăng nhập trước khi tải tệp."
              : err instanceof Error
                ? err.message
                : `Không thể tải tệp "${task.file.name}" lên.`;
          return { status: "rejected" as const, task, message };
        } finally {
          activeControllers.current.delete(task.id);
        }
      })
    );

    if (!mounted.current) return;

    const succeededRefs: UploadedMediaRef[] = [];
    const failedById = new Map<string, string>();
    const doneIds = new Set<string>();

    for (const settled of results) {
      if (settled.status !== "fulfilled") continue;
      const outcome = settled.value;
      if (outcome.status === "fulfilled") {
        doneIds.add(outcome.task.id);
        succeededRefs.push(outcome.uploaded);
        if (outcome.uploaded.mediaId) {
          sessionMediaIds.current.add(outcome.uploaded.mediaId);
        }
        if (showFileList && outcome.task.previewUrl) {
          taskPreviewUrls.current.delete(outcome.task.id);
          const urls = localUrls.current;
          if (!multiple) {
            for (const url of urls.values()) revokeBlobUrl(url);
            urls.clear();
          }
          const prevUrl = urls.get(outcome.uploaded.objectKey);
          if (prevUrl) revokeBlobUrl(prevUrl);
          urls.set(outcome.uploaded.objectKey, outcome.task.previewUrl);
        } else {
          revokeTaskPreview(outcome.task.id);
        }
      } else if (outcome.status === "aborted") {
        doneIds.add(outcome.task.id);
        revokeTaskPreview(outcome.task.id);
      } else {
        failedById.set(outcome.task.id, outcome.message);
      }
    }

    if (succeededRefs.length > 0 && showFileList) {
      setLocalUrlsByKey(new Map(localUrls.current));
    }

    setTasks((prev) =>
      prev
        .filter((task) => !doneIds.has(task.id))
        .map((task) => {
          const failureMessage = failedById.get(task.id);
          return failureMessage
            ? { ...task, status: "error" as const, error: failureMessage }
            : task;
        })
    );

    if (succeededRefs.length > 0) {
      if (!multiple && cancelOnRemove) {
        const replaced = itemsRef.current[0];
        if (replaced?.mediaId && sessionMediaIds.current.has(replaced.mediaId)) {
          sessionMediaIds.current.delete(replaced.mediaId);
          void cancelMediaUpload(replaced.mediaId, { scope, organizationId });
        }
      }
      const next = multiple
        ? [...itemsRef.current, ...succeededRefs]
        : succeededRefs.slice(0, 1);
      itemsRef.current = next;
      onChange(serializeUploadedMediaRefs(next));
      toast.success(`Đã tải lên ${succeededRefs.length} tệp.`);
    }

    if (failedById.size > 0) {
      const firstError = failedById.values().next().value;
      if (firstError) toast.error(firstError);
    }
  }

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (selected.length === 0) return;

    const files = multiple ? selected : selected.slice(0, 1);
    const activeSignatures = new Set(
      tasksRef.current
        .filter((task) => task.status === "uploading")
        .map((task) => task.fileKey)
    );

    const validFiles: File[] = [];
    for (const file of files) {
      if (allowedMimeTypes.length > 0 && !allowedMimeTypes.includes(file.type)) {
        toast.error(`Định dạng "${file.name}" chưa được hỗ trợ.`);
        return;
      }
      if (file.size > maxBytes) {
        toast.error(`Tệp "${file.name}" vượt quá giới hạn ${maxSizeMb}MB.`);
        return;
      }
      const signature = getFileSignature(file);
      if (activeSignatures.has(signature)) {
        toast.error(`Tệp "${file.name}" đang được tải lên.`);
        continue;
      }
      activeSignatures.add(signature);
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    if (typeof maxFiles === "number" && maxFiles > 0) {
      const remaining =
        maxFiles -
        itemsRef.current.length -
        tasksRef.current.filter((task) => task.status === "uploading").length;
      if (multiple && remaining <= 0) {
        toast.error(`Chỉ được tải tối đa ${maxFiles} tệp.`);
        return;
      }
      if (multiple && validFiles.length > remaining) {
        validFiles.splice(remaining);
      }
    }

    const batch: UploadTask[] = validFiles.map((file, idx) => {
      const id = `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
      const controller = new AbortController();
      activeControllers.current.set(id, controller);
      let previewUrl: string | undefined;
      if (showFileList && DEFAULT_MIME_TYPES.includes(file.type)) {
        previewUrl = createBlobUrl(file);
        if (previewUrl) taskPreviewUrls.current.set(id, previewUrl);
      }
      return {
        id,
        fileKey: getFileSignature(file),
        file,
        previewUrl,
        progress: 0,
        status: "uploading",
        controller,
      };
    });

    setTasks((prev) => [...prev, ...batch]);
    void processTasks(batch);
  }

  function handleCancelTask(taskId: string) {
    const controller = activeControllers.current.get(taskId);
    if (controller) {
      controller.abort();
      activeControllers.current.delete(taskId);
    }
    revokeTaskPreview(taskId);
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
  }

  function handleRetryTask(taskId: string) {
    const failed = tasksRef.current.find((task) => task.id === taskId);
    if (!failed) return;
    const controller = new AbortController();
    activeControllers.current.set(taskId, controller);
    const retried: UploadTask = {
      ...failed,
      progress: 0,
      status: "uploading",
      error: undefined,
      controller,
    };
    setTasks((prev) =>
      prev.map((task) => (task.id === taskId ? retried : task))
    );
    void processTasks([retried]);
  }

  function handleRemove(objectKey: string) {
    const removed = itemsRef.current.find((item) => item.objectKey === objectKey);
    const localUrl = localUrls.current.get(objectKey);
    if (localUrl) {
      revokeBlobUrl(localUrl);
      localUrls.current.delete(objectKey);
      setLocalUrlsByKey(new Map(localUrls.current));
    }
    if (
      cancelOnRemove &&
      removed?.mediaId &&
      sessionMediaIds.current.has(removed.mediaId)
    ) {
      sessionMediaIds.current.delete(removed.mediaId);
      void cancelMediaUpload(removed.mediaId, { scope, organizationId });
    }
    const next = itemsRef.current.filter((item) => item.objectKey !== objectKey);
    itemsRef.current = next;
    onChange(serializeUploadedMediaRefs(next));
  }

  return (
    <div className="space-y-3">
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleFilesSelected}
          disabled={disabled || uploading}
          aria-label={inputLabel}
          className="sr-only"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          {!uploading ? <Upload className="h-4 w-4" /> : null}
          {uploading ? "Đang tải lên..." : buttonLabel}
        </Button>
        <span className="text-xs text-muted-foreground">{formatLabel}</span>
      </div>

      {uploading ? (
        <div className="flex items-center gap-3" role="status" aria-live="polite">
          <Progress
            value={totalProgress}
            aria-label={`Tiến độ tải lên ${totalProgress}%`}
          />
          <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
            {totalProgress}%
          </span>
        </div>
      ) : null}

      {tasks.length > 0 ? (
        <div className="flex flex-col gap-2" aria-label="Tiến trình tải tệp">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface-secondary/70 px-3 py-2 text-xs"
            >
              {task.previewUrl && IMAGE_MIME_TYPES.has(task.file.type) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={task.previewUrl}
                  alt={task.file.name}
                  className="h-9 w-9 shrink-0 rounded object-cover"
                />
              ) : null}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium text-foreground">
                  {task.file.name}
                </p>
                {task.status === "uploading" ? (
                  <div className="flex items-center gap-2">
                    <Progress value={task.progress} className="h-1.5" />
                    <span className="tabular-nums text-muted-foreground">
                      {task.progress}%
                    </span>
                  </div>
                ) : (
                  <p className="text-destructive" role="alert">
                    {task.error}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {task.status === "error" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRetryTask(task.id)}
                    aria-label={`Thử lại ${task.file.name}`}
                    className="h-7 px-2 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Thử lại
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleCancelTask(task.id)}
                  aria-label={
                    task.status === "uploading"
                      ? `Hủy tải ${task.file.name}`
                      : `Đóng lỗi ${task.file.name}`
                  }
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {showFileList && items.length > 0 ? (
        <EvidenceDocumentsList
          value={value}
          organizationId={organizationId}
          localUrls={localUrlsByKey}
          onRemove={handleRemove}
          disabled={disabled || uploading}
        />
      ) : null}

      {error ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
