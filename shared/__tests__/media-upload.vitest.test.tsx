import { afterEach, describe, expect, it, vi } from "vitest";
import { browserHttpClient } from "@/shared/api/http-client";
import {
  isUploadAbortError,
  normalizeMediaUrl,
  parseUploadedMediaRefs,
  uploadMediaFile,
} from "@/shared/api/media-upload";

interface MockXhrInstance {
  method: string;
  url: string;
  headers: Record<string, string>;
  status: number;
  upload: { onprogress?: (event: ProgressEvent) => void };
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  open: (method: string, url: string) => void;
  setRequestHeader: (k: string, v: string) => void;
  send: (body?: unknown) => void;
  abort: () => void;
}

function stubXmlHttpRequest(
  behavior: (instance: MockXhrInstance, body?: unknown) => void
): MockXhrInstance[] {
  const instances: MockXhrInstance[] = [];
  class MockXMLHttpRequest implements MockXhrInstance {
    method = "";
    url = "";
    headers: Record<string, string> = {};
    status = 200;
    upload: { onprogress?: (event: ProgressEvent) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;

    constructor() {
      instances.push(this);
    }

    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }

    setRequestHeader(k: string, v: string) {
      this.headers[k] = v;
    }

    send(body?: unknown) {
      behavior(this, body);
    }

    abort() {
      this.onabort?.();
    }
  }
  vi.stubGlobal("XMLHttpRequest", MockXMLHttpRequest);
  return instances;
}

describe("media-upload centralized flow", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("executes init -> PUT -> confirm and returns verified mediaId ref", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        if (config.url === "/media/uploads/init") {
          return {
            status: 201,
            data: {
              success: true,
              data: {
                mediaId: "media-123",
                purpose: "ORG_LEGAL_EVIDENCE",
                visibility: "PRIVATE",
                immutable: true,
                bucket: "organization-evidence",
                objectKey: "org-legal/2026/doc.pdf",
                uploadUrl: "https://storage.example.com/signed-put",
                method: "PUT",
                expiresInSeconds: 900,
              },
            },
          };
        }
        if (config.url === "/media/uploads/media-123/confirm") {
          return {
            status: 200,
            data: {
              success: true,
              data: {
                mediaId: "media-123",
                purpose: "ORG_LEGAL_EVIDENCE",
                visibility: "PRIVATE",
                status: "VERIFIED",
                bucket: "organization-evidence",
                objectKey: "org-legal/2026/doc.pdf",
                originalFileName: "gpkd.pdf",
                contentType: "application/pdf",
                publicUrl: null,
              },
            },
          };
        }
        throw new Error(`Unexpected call: ${config.url}`);
      });

    const xhrs = stubXmlHttpRequest((xhr) => {
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 50,
        total: 100,
      } as ProgressEvent);
      xhr.status = 200;
      xhr.onload?.();
    });

    const progressEvents: number[] = [];
    const file = new File(["pdf-bytes"], "gpkd.pdf", { type: "application/pdf" });
    const result = await uploadMediaFile({
      purpose: "ORG_LEGAL_EVIDENCE",
      file,
      documentType: "COMPANY",
      onProgress: (pct) => progressEvents.push(pct),
    });

    expect(result).toEqual({
      mediaId: "media-123",
      documentType: "COMPANY",
      fileName: "gpkd.pdf",
      objectKey: "org-legal/2026/doc.pdf",
      bucket: "organization-evidence",
      contentType: "application/pdf",
      publicUrl: undefined,
    });
    expect(xhrs).toHaveLength(1);
    expect(xhrs[0].method).toBe("PUT");
    expect(xhrs[0].url).toBe("https://storage.example.com/signed-put");
    expect(progressEvents).toContain(100);
    expect(requestSpy).toHaveBeenCalledTimes(2);
  });

  it("rewrites relative /api/v1 local uploadUrl through /api/gateway proxy", async () => {
    vi.spyOn(browserHttpClient, "request").mockImplementation(async (config) => {
      if (config.url === "/media/uploads/init") {
        return {
          status: 201,
          data: {
            success: true,
            data: {
              mediaId: "media-local-1",
              purpose: "CATALOG_PRODUCT_IMAGE",
              visibility: "PUBLIC",
              immutable: false,
              bucket: "product-images",
              objectKey: "catalog/org-1/photo.png",
              uploadUrl: "/api/v1/media/local/media-local-1?token=abc",
              method: "PUT",
              expiresInSeconds: 900,
              localFallback: true,
            },
          },
        };
      }
      return {
        status: 200,
        data: {
          success: true,
          data: {
            mediaId: "media-local-1",
            purpose: "CATALOG_PRODUCT_IMAGE",
            visibility: "PUBLIC",
            status: "VERIFIED",
            bucket: "product-images",
            objectKey: "catalog/org-1/photo.png",
            originalFileName: "photo.png",
            contentType: "image/png",
            publicUrl: "https://cdn.example.com/photo.png",
          },
        },
      };
    });

    const xhrs = stubXmlHttpRequest((xhr) => {
      xhr.status = 200;
      xhr.onload?.();
    });

    const file = new File(["png"], "photo.png", { type: "image/png" });
    const result = await uploadMediaFile({
      purpose: "CATALOG_PRODUCT_IMAGE",
      file,
      organizationId: "org-1",
      scope: "org",
    });

    expect(xhrs[0].url).toBe("/api/gateway/media/local/media-local-1?token=abc");
    expect(result.publicUrl).toBe("https://cdn.example.com/photo.png");
  });

  it("cancels media session when aborted during PUT", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        if (config.url === "/media/uploads/init") {
          return {
            status: 201,
            data: {
              success: true,
              data: {
                mediaId: "media-abort",
                purpose: "PROVIDER_QUALIFICATION",
                visibility: "PRIVATE",
                immutable: true,
                bucket: "organization-evidence",
                objectKey: "qual/doc.pdf",
                uploadUrl: "https://storage.example.com/put",
                method: "PUT",
                expiresInSeconds: 900,
              },
            },
          };
        }
        if (
          config.url === "/media/uploads/media-abort" &&
          config.method === "DELETE"
        ) {
          return { status: 204, data: null };
        }
        throw new Error(`Unexpected call: ${config.url}`);
      });

    const controller = new AbortController();
    stubXmlHttpRequest(() => {
      controller.abort();
    });

    const file = new File(["pdf"], "cert.pdf", { type: "application/pdf" });
    let caught: unknown;
    try {
      await uploadMediaFile({
        purpose: "PROVIDER_QUALIFICATION",
        file,
        organizationId: "org-1",
        scope: "org",
        signal: controller.signal,
      });
    } catch (err) {
      caught = err;
    }

    expect(isUploadAbortError(caught)).toBe(true);
    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/media/uploads/media-abort",
        method: "DELETE",
      })
    );
  });

  it("cancels media session when confirmation fails", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        if (config.url === "/media/uploads/init") {
          return {
            status: 201,
            data: {
              success: true,
              data: {
                mediaId: "media-confirm-fail",
                purpose: "ORG_LEGAL_EVIDENCE",
                visibility: "PRIVATE",
                immutable: true,
                bucket: "organization-evidence",
                objectKey: "org/doc.pdf",
                uploadUrl: "https://storage.example.com/put",
                method: "PUT",
                expiresInSeconds: 900,
              },
            },
          };
        }
        if (config.url === "/media/uploads/media-confirm-fail/confirm") {
          throw new Error("Hash mismatch");
        }
        if (
          config.url === "/media/uploads/media-confirm-fail" &&
          config.method === "DELETE"
        ) {
          return { status: 204, data: null };
        }
        throw new Error(`Unexpected call: ${config.url}`);
      });

    stubXmlHttpRequest((xhr) => {
      xhr.status = 200;
      xhr.onload?.();
    });

    const file = new File(["pdf"], "doc.pdf", { type: "application/pdf" });
    await expect(
      uploadMediaFile({ purpose: "ORG_LEGAL_EVIDENCE", file })
    ).rejects.toThrow("Hash mismatch");

    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/media/uploads/media-confirm-fail",
        method: "DELETE",
      })
    );
  });

  it("parses both centralized mediaId refs and legacy objectKey refs", () => {
    const refs = parseUploadedMediaRefs(
      JSON.stringify([
        {
          mediaId: "m-1",
          documentType: "CATALOG_PRODUCT_IMAGE",
          fileName: "part.png",
          objectKey: "catalog/part.png",
          bucket: "product-images",
          publicUrl: "https://cdn.example.com/part.png",
        },
        {
          documentType: "COMPANY",
          fileName: "legacy.pdf",
          objectKey: "organizations/legacy.pdf",
          bucket: "organization-evidence",
        },
      ])
    );
    expect(refs).toHaveLength(2);
    expect(refs[0].mediaId).toBe("m-1");
    expect(refs[0].publicUrl).toBe("https://cdn.example.com/part.png");
    expect(refs[1].mediaId).toBeUndefined();
    expect(refs[1].objectKey).toBe("organizations/legacy.pdf");

    const csv = parseUploadedMediaRefs("org/a.pdf, org/b.pdf");
    expect(csv.map((item) => item.objectKey)).toEqual(["org/a.pdf", "org/b.pdf"]);
  });

  it("rewrites relative /api/v1/ media URLs to /api/gateway/ while preserving external HTTPS URLs", () => {
    expect(normalizeMediaUrl("/api/v1/media/local/bucket/file.jpg")).toBe(
      "/api/gateway/media/local/bucket/file.jpg"
    );
    expect(normalizeMediaUrl("https://cdn.example.com/signed.jpg")).toBe(
      "https://cdn.example.com/signed.jpg"
    );
  });
});
