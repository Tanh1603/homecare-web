import { describe, expect, it } from "vitest";
import type { InternalAxiosRequestConfig } from "axios";
import { browserHttpClient } from "./http-client";

describe("browserHttpClient FormData multipart transport", () => {
  it("preserves FormData intact and strips default application/json Content-Type", async () => {
    const fd = new FormData();
    fd.append("file", new Blob(["img-bytes"], { type: "image/png" }), "evidence.png");

    let capturedConfig: InternalAxiosRequestConfig | null = null;
    await browserHttpClient.request({
      url: "/bookings/bk-1/work-evidence",
      method: "POST",
      data: fd,
      adapter: async (config) => {
        capturedConfig = config;
        return {
          data: { success: true, data: { id: "ev-1", signedUrl: "https://cdn.example/ev-1.png" } },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      },
    });

    expect(capturedConfig).not.toBeNull();
    expect(capturedConfig!.data instanceof FormData).toBe(true);
    const contentType =
      capturedConfig!.headers?.get?.("Content-Type") ??
      (capturedConfig!.headers as Record<string, unknown>)?.["Content-Type"];
    expect(contentType).not.toBe("application/json");
  });
});
