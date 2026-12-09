"use client";

import * as React from "react";
import Image from "next/image";
import { ExternalLink, FileText, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { unwrapApiResponse, type ApiResponse } from "@/shared/api/api-envelope";
import {
  normalizeMediaUrl,
  parseUploadedMediaRefs,
  type UploadedMediaRef,
} from "@/shared/api/media-upload";
import { Badge } from "@/shared/ui/badge";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/shared/ui/attachment";

const DEFAULT_DOCUMENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  COMPANY: "Công ty / Doanh nghiệp",
  HOUSEHOLD_BUSINESS: "Hộ kinh doanh",
  INDIVIDUAL: "Cá nhân hành nghề",
  AC_REPAIR_INSTALL: "Sửa chữa & Lắp đặt máy lạnh",
  ELECTRICAL_REPAIR: "Sửa chữa điện dân dụng",
  WATER_HEATER_GAS: "Máy nước nóng & Thiết bị gas",
};

function isImageMedia(
  contentType?: string,
  nameOrKey?: string,
  documentType?: string,
  previewUrl?: string
): boolean {
  if (contentType?.startsWith("image/")) return true;
  if (documentType === "PUBLIC_IMAGE" || documentType === "PUBLIC_AVATAR") {
    return true;
  }
  const imageExt = /\.(png|jpe?g|webp|gif)(\?.*)?$/i;
  return Boolean(
    (nameOrKey && imageExt.test(nameOrKey)) ||
      (previewUrl && imageExt.test(previewUrl))
  );
}

function getItemCacheKey(item: UploadedMediaRef): string {
  return item.mediaId ? `media:${item.mediaId}` : item.objectKey;
}

function buildSignedUrlEndpoint(
  organizationId: string,
  item: UploadedMediaRef
): string {
  const query = item.mediaId
    ? `mediaId=${encodeURIComponent(item.mediaId)}`
    : `objectKey=${encodeURIComponent(item.objectKey)}`;
  return `/api/gateway/organizations/${encodeURIComponent(organizationId)}/evidence/signed-url?${query}`;
}

export function EvidenceDocumentsList({
  value,
  organizationId,
  localUrls,
  emptyText = "Chưa có tài liệu chứng minh pháp lý nào được tải lên.",
  onRemove,
  removingKey,
  disabled = false,
}: {
  value?: string | null;
  organizationId?: string;
  localUrls?: ReadonlyMap<string, string>;
  emptyText?: string;
  onRemove?: (objectKey: string) => void;
  removingKey?: string | null;
  disabled?: boolean;
}) {
  const items = React.useMemo(() => parseUploadedMediaRefs(value), [value]);
  const [openingKey, setOpeningKey] = React.useState<string | null>(null);
  const [signedUrls, setSignedUrls] = React.useState<Record<string, string>>({});
  const failedCacheKeys = React.useRef(new Set<string>());

  React.useEffect(() => {
    if (!organizationId || items.length === 0) return;
    const imageItems = items.filter((it) => {
      const cacheKey = getItemCacheKey(it);
      return (
        isImageMedia(it.contentType, it.fileName || it.objectKey) &&
        !it.publicUrl &&
        !/^https?:\/\//i.test(it.objectKey) &&
        !localUrls?.has(it.objectKey) &&
        !signedUrls[cacheKey] &&
        !failedCacheKeys.current.has(cacheKey)
      );
    });
    if (imageItems.length === 0) return;
    let cancelled = false;
    void Promise.all(
      imageItems.map(async (it) => {
        const cacheKey = getItemCacheKey(it);
        try {
          const res = await fetch(buildSignedUrlEndpoint(organizationId, it), {
            headers: { "x-homecare-scope": "personal" },
          });
          if (!res.ok) return null;
          const json = (await res.json()) as ApiResponse<{ signedUrl?: string }>;
          const data = unwrapApiResponse(json);
          return data.signedUrl ? ([cacheKey, normalizeMediaUrl(data.signedUrl)] as const) : null;
        } catch {
          return null;
        }
      })
    ).then((pairs) => {
      if (cancelled) return;
      const updates: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) updates[pair[0]] = pair[1];
      }
      if (Object.keys(updates).length > 0) {
        setSignedUrls((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [items, organizationId, localUrls, signedUrls]);

  async function handleOpenSigned(item: UploadedMediaRef) {
    if (!organizationId) return;
    const cacheKey = getItemCacheKey(item);
    const cached = signedUrls[cacheKey];
    if (cached) {
      window.open(cached, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningKey(item.objectKey);
    try {
      const res = await fetch(buildSignedUrlEndpoint(organizationId, item), {
        headers: { "x-homecare-scope": "personal" },
      });
      const json = (await res.json()) as ApiResponse<{ signedUrl?: string }>;
      const data = unwrapApiResponse(json);
      if (!data.signedUrl) {
        toast.error("Không thể tạo liên kết xem tài liệu.");
        return;
      }
      const safeUrl = normalizeMediaUrl(data.signedUrl);
      failedCacheKeys.current.delete(cacheKey);
      setSignedUrls((prev) => ({ ...prev, [cacheKey]: safeUrl }));
      window.open(safeUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể mở tài liệu."
      );
    } finally {
      setOpeningKey(null);
    }
  }

  if (items.length === 0) {
    if (value && value.trim()) {
      return (
        <p className="rounded-md border border-border-subtle bg-surface-secondary px-3 py-2 font-mono text-xs text-foreground break-all">
          {value.trim()}
        </p>
      );
    }
    return <p className="text-xs text-muted-foreground">{emptyText}</p>;
  }

  return (
    <div
      role="list"
      aria-label="Danh sách tài liệu đã tải lên"
      className="flex min-w-0 flex-col gap-2"
    >
      {items.map((item) => {
        const typeLabel =
          DEFAULT_DOCUMENT_TYPE_LABELS[item.documentType ?? ""] ??
          item.documentType;
        const cacheKey = getItemCacheKey(item);
        const directPublicUrl =
          item.publicUrl && /^https?:\/\//i.test(item.publicUrl)
            ? item.publicUrl
            : undefined;
        const viewUrl =
          localUrls?.get(item.objectKey) ??
          directPublicUrl ??
          (/^https?:\/\//i.test(item.objectKey) ? item.objectKey : undefined);
        const previewSrc = viewUrl ?? signedUrls[cacheKey];
        const showThumb =
          Boolean(previewSrc) &&
          isImageMedia(
            item.contentType,
            item.fileName || item.objectKey,
            item.documentType,
            previewSrc
          );
        const isOpening = openingKey === item.objectKey;
        const isRemoving = removingKey === item.objectKey;

        return (
          <Attachment
            key={`${item.mediaId ?? item.bucket}-${item.objectKey}`}
            size="sm"
            role="listitem"
            className="w-full rounded-lg border-border bg-surface-secondary/70"
          >
            <AttachmentMedia variant={showThumb ? "image" : "icon"}>
              {showThumb && previewSrc ? (
                <Image
                  src={previewSrc}
                  alt={item.fileName}
                  width={40}
                  height={40}
                  unoptimized
                  onError={() => {
                    if (!viewUrl && signedUrls[cacheKey]) {
                      failedCacheKeys.current.add(cacheKey);
                      setSignedUrls((prev) => {
                        const next = { ...prev };
                        delete next[cacheKey];
                        return next;
                      });
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <FileText aria-hidden="true" />
              )}
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle className="whitespace-normal wrap-break-word">
                {item.fileName}
              </AttachmentTitle>
              <AttachmentDescription>
                {item.contentType ?? "Tệp đính kèm"}
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions className="max-w-full flex-wrap">
              {typeLabel ? (
                <Badge variant="outline" className="min-w-0 whitespace-normal wrap-break-word text-[11px]">
                  {typeLabel}
                </Badge>
              ) : null}
              {viewUrl ? (
                <AttachmentAction asChild size="sm" variant="ghost">
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Xem ${item.fileName}`}
                  >
                    Xem
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </AttachmentAction>
              ) : organizationId ? (
                <AttachmentAction
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isOpening || isRemoving || disabled}
                  onClick={() => void handleOpenSigned(item)}
                  className="h-7 px-2 text-xs text-primary"
                  aria-label={`Xem ${item.fileName}`}
                >
                  {isOpening ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3 w-3" />
                  )}
                  Xem
                </AttachmentAction>
              ) : null}
              {onRemove ? (
                <AttachmentAction
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isRemoving || disabled}
                  onClick={() => onRemove(item.objectKey)}
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  aria-label={`Xóa tệp ${item.fileName}`}
                >
                  {isRemoving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </AttachmentAction>
              ) : null}
            </AttachmentActions>
          </Attachment>
        );
      })}
    </div>
  );
}
