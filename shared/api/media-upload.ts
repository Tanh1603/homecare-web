import { unwrapApiResponse, type ApiResponse } from "./api-envelope";
import { gatewayHeaders, requestGateway } from "./http-client";

export type MediaPurpose =
  | "PRIVATE_DOCUMENT"
  | "PRIVATE_EVIDENCE"
  | "PRIVATE_IMAGE"
  | "PUBLIC_IMAGE"
  | "PUBLIC_AVATAR";

export type MediaScope = "personal" | "org" | "organization";

export interface UploadedMediaRef {
  mediaId?: string;
  documentType: string;
  fileName: string;
  objectKey: string;
  bucket: string;
  contentType?: string;
  publicUrl?: string;
}

export interface MediaUploadInitRequest {
  purpose: MediaPurpose;
  fileName: string;
  contentType: string;
  expectedSizeBytes?: number;
  organizationId?: string;
}

export interface MediaUploadInitResponse {
  mediaId: string;
  purpose: MediaPurpose | string;
  visibility: "PUBLIC" | "PRIVATE" | string;
  immutable: boolean;
  bucket: string;
  objectKey: string;
  uploadUrl: string;
  method: string;
  expiresInSeconds: number;
  uploadUrlExpiresAt?: string;
  sessionExpiresAt?: string;
  localFallback?: boolean;
}

export interface MediaAssetResponse {
  mediaId: string;
  ownerUserId?: string;
  organizationId?: string | null;
  purpose: MediaPurpose | string;
  visibility: "PUBLIC" | "PRIVATE" | string;
  status: string;
  bucket: string;
  objectKey: string;
  originalFileName: string;
  contentType: string;
  sizeBytes?: number | null;
  sha256?: string | null;
  publicUrl?: string | null;
  immutable?: boolean;
  createdAt?: string;
  verifiedAt?: string | null;
}

export interface MediaRequestOptions {
  scope?: MediaScope;
  organizationId?: string;
  signal?: AbortSignal;
}

export interface UploadMediaFileOptions extends MediaRequestOptions {
  purpose: MediaPurpose;
  file: File;
  documentType?: string;
  onProgress?: (percentage: number) => void;
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  bucket: string;
  objectKey: string;
  token?: string | null;
  expiresInSeconds: number;
  method: string;
  localFallback: boolean;
}

function normalizeScope(scope?: MediaScope): "personal" | "organization" {
  return scope === "org" || scope === "organization" ? "organization" : "personal";
}

export function normalizeMediaUrl(mediaUrl: string): string {
  return mediaUrl.startsWith("/api/v1/")
    ? mediaUrl.replace(/^\/api\/v1\//, "/api/gateway/")
    : mediaUrl;
}

function normalizeUploadUrl(uploadUrl: string): string {
  return normalizeMediaUrl(uploadUrl);
}

function createAbortError(fileName?: string): Error {
  const err = new Error(
    fileName ? `Đã hủy tải tệp "${fileName}".` : "Đã hủy tải tệp."
  );
  err.name = "AbortError";
  return err;
}

export function isUploadAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name;
  return name === "AbortError" || name === "CanceledError";
}

export async function initMediaUpload(
  input: MediaUploadInitRequest,
  options?: MediaRequestOptions
): Promise<MediaUploadInitResponse> {
  const organizationId = options?.organizationId ?? input.organizationId;
  return requestGateway<MediaUploadInitResponse>({
    url: "/media/uploads/init",
    method: "POST",
    headers: gatewayHeaders({
      scope: normalizeScope(options?.scope),
      organizationId,
    }),
    data: organizationId ? { ...input, organizationId } : input,
    signal: options?.signal,
  });
}

export async function confirmMediaUpload(
  mediaId: string,
  options?: MediaRequestOptions
): Promise<MediaAssetResponse> {
  return requestGateway<MediaAssetResponse>({
    url: `/media/uploads/${encodeURIComponent(mediaId)}/confirm`,
    method: "POST",
    headers: gatewayHeaders({
      scope: normalizeScope(options?.scope),
      organizationId: options?.organizationId,
    }),
    signal: options?.signal,
  });
}

export async function getMediaReadUrl(
  mediaId: string,
  options?: MediaRequestOptions
): Promise<string | null> {
  if (!mediaId) return null;
  const res = await requestGateway<{ readUrl?: string | null; url?: string | null }>({
    url: `/media/${encodeURIComponent(mediaId)}/read-url`,
    method: "GET",
    headers: gatewayHeaders({
      scope: normalizeScope(options?.scope),
      organizationId: options?.organizationId,
    }),
    signal: options?.signal,
  });
  const raw = res?.readUrl || res?.url || null;
  return raw ? normalizeMediaUrl(raw) : null;
}

export async function cancelMediaUpload(
  mediaId: string,
  options?: Omit<MediaRequestOptions, "signal">
): Promise<void> {
  if (!mediaId) return;
  try {
    await requestGateway<null>({
      url: `/media/uploads/${encodeURIComponent(mediaId)}`,
      method: "DELETE",
      headers: gatewayHeaders({
        scope: normalizeScope(options?.scope),
        organizationId: options?.organizationId,
      }),
    });
  } catch {
    // Best-effort orphan cleanup should not mask primary user actions/errors
  }
}

export async function uploadFileToSignedUrl(
  uploadUrl: string,
  file: File,
  method = "PUT",
  onProgress?: (percentage: number) => void,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted) {
    throw createAbortError(file.name);
  }
  const targetUrl = normalizeUploadUrl(uploadUrl);
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const cleanup = () => {
      signal?.removeEventListener("abort", handleAbort);
    };
    const handleAbort = () => {
      cleanup();
      request.abort();
      reject(createAbortError(file.name));
    };

    if (signal) {
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    request.open(method || "PUT", targetUrl);
    request.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream"
    );
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };
    request.onload = () => {
      cleanup();
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Tải tệp "${file.name}" thất bại (${request.status}).`));
      }
    };
    request.onerror = () => {
      cleanup();
      reject(new Error(`Không thể tải tệp "${file.name}" lên.`));
    };
    request.onabort = () => {
      cleanup();
      reject(createAbortError(file.name));
    };
    request.send(file);
  });
}

export async function uploadMediaFile(
  options: UploadMediaFileOptions
): Promise<UploadedMediaRef> {
  const {
    purpose,
    file,
    documentType = "MEDIA",
    organizationId,
    scope = "personal",
    signal,
    onProgress,
  } = options;

  const init = await initMediaUpload(
    {
      purpose,
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      expectedSizeBytes: file.size > 0 ? file.size : undefined,
      organizationId,
    },
    { scope, organizationId, signal }
  );

  try {
    await uploadFileToSignedUrl(
      init.uploadUrl,
      file,
      init.method || "PUT",
      (pct) => onProgress?.(Math.min(95, pct)),
      signal
    );
    const confirmed = await confirmMediaUpload(init.mediaId, {
      scope,
      organizationId,
      signal,
    });
    onProgress?.(100);
    return {
      mediaId: confirmed.mediaId,
      documentType,
      fileName: confirmed.originalFileName || file.name,
      objectKey: confirmed.objectKey,
      bucket: confirmed.bucket,
      contentType: confirmed.contentType || file.type || undefined,
      publicUrl: confirmed.publicUrl ?? undefined,
    };
  } catch (err) {
    await cancelMediaUpload(init.mediaId, { scope, organizationId });
    throw err;
  }
}

export async function requestPresignedUpload(
  presignUrl: string,
  input: {
    fileName: string;
    contentType: string;
    documentType?: string;
  },
  scope: MediaScope = "personal"
): Promise<PresignedUploadResponse> {
  const res = await fetch(presignUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-homecare-scope": normalizeScope(scope),
    },
    body: JSON.stringify(input),
  });
  const json = (await res.json()) as ApiResponse<PresignedUploadResponse>;
  return unwrapApiResponse(json);
}

export async function uploadFileViaPresignedUrl(options: {
  presignUrl: string;
  file: File;
  documentType?: string;
  scope?: MediaScope;
  signal?: AbortSignal;
  onProgress?: (percentage: number) => void;
}): Promise<UploadedMediaRef> {
  const {
    presignUrl,
    file,
    documentType = "MEDIA",
    scope = "personal",
    signal,
    onProgress,
  } = options;
  const presigned = await requestPresignedUpload(
    presignUrl,
    {
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      documentType,
    },
    scope
  );
  await uploadFileToSignedUrl(
    presigned.uploadUrl,
    file,
    presigned.method || "PUT",
    onProgress,
    signal
  );
  return {
    documentType,
    fileName: file.name,
    objectKey: presigned.objectKey,
    bucket: presigned.bucket,
    contentType: file.type || undefined,
  };
}

export function parseUploadedMediaRefs(raw?: string | null): UploadedMediaRef[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .filter(
          (item): item is UploadedMediaRef =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as UploadedMediaRef).objectKey === "string"
        )
        .map((item) => ({
          ...(item.mediaId ? { mediaId: item.mediaId } : {}),
          documentType: item.documentType || "MEDIA",
          fileName: item.fileName || item.objectKey.split("/").pop() || item.objectKey,
          objectKey: item.objectKey,
          bucket: item.bucket || "",
          ...(item.contentType ? { contentType: item.contentType } : {}),
          ...(item.publicUrl ? { publicUrl: item.publicUrl } : {}),
        }));
    }
  } catch {
    // Fallback for legacy comma-separated string references
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((ref) => ({
      documentType: "LEGAL_DOCUMENT",
      fileName: ref.split("/").pop() || ref,
      objectKey: ref,
      bucket: "organization-evidence",
    }));
}

export function serializeUploadedMediaRefs(refs: UploadedMediaRef[]): string {
  return refs.length > 0 ? JSON.stringify(refs) : "";
}
