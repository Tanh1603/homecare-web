"use client";

import * as React from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
  uploadFileViaPresignedUrl,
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

export interface FileUploaderProps {
  value: string;
  onChange: (nextValue: string) => void;
  presignUrl?: string;
  uploadFile?: (file: File) => Promise<UploadedMediaRef>;
  organizationId?: string;
  documentType?: string;
  scope?: "personal" | "org";
  hint?: string;
  accept?: string;
  allowedMimeTypes?: string[];
  maxSizeMb?: number;
  multiple?: boolean;
  inputLabel?: string;
  buttonLabel?: string;
  formatLabel?: string;
  disabled?: boolean;
  error?: string;
  showFileList?: boolean;
  onAuthRequired?: () => void;
}

export function FileUploader({
  value,
  onChange,
  presignUrl,
  uploadFile,
  organizationId,
  documentType = "MEDIA",
  scope = "personal",
  hint,
  accept = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp",
  allowedMimeTypes = DEFAULT_MIME_TYPES,
  maxSizeMb = 10,
  multiple = true,
  inputLabel = "Chọn tệp tải lên",
  buttonLabel = "Tải tệp lên",
  formatLabel = `PDF, JPG, PNG, WEBP · Tối đa ${maxSizeMb}MB/tệp`,
  disabled,
  error,
  showFileList = true,
  onAuthRequired,
}: FileUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mounted = React.useRef(true);
  const localUrls = React.useRef(new Map<string, string>());
  const [localUrlsByKey, setLocalUrlsByKey] = React.useState<ReadonlyMap<string, string>>();
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const items = React.useMemo(() => parseUploadedMediaRefs(value), [value]);
  const maxBytes = maxSizeMb * 1024 * 1024;

  React.useEffect(() => {
    mounted.current = true;
    const urls = localUrls.current;
    return () => {
      mounted.current = false;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    for (const file of files) {
      if (allowedMimeTypes.length > 0 && !allowedMimeTypes.includes(file.type)) {
        toast.error(`Định dạng "${file.name}" chưa được hỗ trợ.`);
        return;
      }
      if (file.size > maxBytes) {
        toast.error(`Tệp "${file.name}" vượt quá giới hạn ${maxSizeMb}MB.`);
        return;
      }
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const fileProgress = files.map(() => 0);
      const uploaded = await Promise.all(
        files.map((file, index) => {
          const updateProgress = (percentage: number) => {
            fileProgress[index] = percentage;
            setUploadProgress(
              Math.round(fileProgress.reduce((sum, item) => sum + item, 0) / files.length)
            );
          };
          if (uploadFile) return uploadFile(file).then((result) => {
            updateProgress(100);
            return result;
          });
          if (!presignUrl) {
            throw new Error("Thiếu cấu hình presignUrl cho FileUploader.");
          }
          return uploadFileViaPresignedUrl({
            presignUrl,
            file,
            documentType,
            scope,
            onProgress: updateProgress,
          });
        })
      );
      if (!mounted.current) return;
      if (showFileList) {
        const urls = localUrls.current;
        if (!multiple) {
          for (const url of urls.values()) URL.revokeObjectURL(url);
          urls.clear();
        }
        const selected = multiple ? uploaded : uploaded.slice(0, 1);
        selected.forEach((item, index) => {
          const file = files[index];
          if (!DEFAULT_MIME_TYPES.includes(file.type)) return;
          const previousUrl = urls.get(item.objectKey);
          if (previousUrl) URL.revokeObjectURL(previousUrl);
          urls.set(item.objectKey, URL.createObjectURL(file));
        });
        setLocalUrlsByKey(new Map(urls));
      }
      const next = multiple ? [...items, ...uploaded] : uploaded.slice(0, 1);
      onChange(serializeUploadedMediaRefs(next));
      toast.success(`Đã tải lên ${uploaded.length} tệp.`);
    } catch (err) {
      if (err instanceof GatewayApiError && err.status === 401) {
        onAuthRequired?.();
        toast.error("Vui lòng đăng nhập trước khi tải tệp.");
      } else {
        toast.error(
          err instanceof Error ? err.message : "Không thể tải tệp lên."
        );
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  function handleRemove(objectKey: string) {
    const localUrl = localUrls.current.get(objectKey);
    if (localUrl) {
      URL.revokeObjectURL(localUrl);
      localUrls.current.delete(objectKey);
      setLocalUrlsByKey(new Map(localUrls.current));
    }
    const next = items.filter((item) => item.objectKey !== objectKey);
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
          onChange={(e) => void handleFilesSelected(e)}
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
          {!uploading ? (
            <Upload className="h-4 w-4" />
          ) : null}
          {uploading ? "Đang tải lên..." : buttonLabel}
        </Button>
        <span className="text-xs text-muted-foreground">{formatLabel}</span>
      </div>

      {uploading ? (
        <div className="flex items-center gap-3" role="status" aria-live="polite">
          <Progress value={uploadProgress} aria-label={`Tiến độ tải lên ${uploadProgress}%`} />
          <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{uploadProgress}%</span>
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
