import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import {
  GatewayApiError,
  unwrapApiResponse,
  type ApiResponse,
} from "./api-envelope";

const webEtagStore = new Map<string, string>();
let activeRefreshPromise: Promise<boolean> | null = null;

export function clearWebEtagStore(): void {
  webEtagStore.clear();
}

function normalizeEtag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.startsWith("W/") ? trimmed.slice(2).trim() : trimmed;
}

function parseVersionNumber(etag: string | null): number | null {
  if (!etag) return null;
  const m = /^"?v(\d+)"?$/.exec(etag.trim());
  return m ? Number(m[1]) : null;
}

function resolveEtagResourceKey(url?: string): string | null {
  if (!url) return null;
  const path = url.split("?")[0]?.replace(/^\/api\/gateway/, "") ?? "";
  if (!path.startsWith("/")) return null;
  // Map sub-action paths like /bookings/{id}/work-updates -> /bookings/{id}
  const bookingMatch = /^(\/bookings\/[^/]+)(?:\/|$)/.exec(path);
  if (bookingMatch) return bookingMatch[1];
  const srMatch = /^(\/service-requests\/[^/]+)(?:\/|$)/.exec(path);
  if (srMatch) return srMatch[1];
  const returnMatch = /^(\/orders\/[^/]+\/returns\/[^/]+)(?:\/|$)/.exec(path);
  if (returnMatch) return returnMatch[1];
  const schedMatch = /^(\/organizations\/[^/]+\/technicians\/[^/]+\/schedules\/[^/]+)(?:\/|$)/.exec(path);
  if (schedMatch) return schedMatch[1];
  const deviceMatch = /^(\/devices\/[^/]+)(?:\/|$)/.exec(path);
  if (deviceMatch) return deviceMatch[1];
  const reviewMatch = /^(\/service-reviews\/[^/]+)(?:\/|$)/.exec(path);
  if (reviewMatch) return reviewMatch[1];
  return null;
}

async function refreshBrowserSessionOnce(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      try {
        const supabase = createSupabaseBrowserClient();
        const { data, error } = await supabase.auth.refreshSession();
        return !error && Boolean(data.session?.access_token);
      } catch {
        return false;
      } finally {
        activeRefreshPromise = null;
      }
    })();
  }
  return activeRefreshPromise;
}

export const browserHttpClient = axios.create({
  baseURL: "/api/gateway",
  headers: {
    "Content-Type": "application/json",
  },
});

browserHttpClient.interceptors.request.use((config) => {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    if (config.headers && typeof config.headers.delete === "function") {
      config.headers.delete("Content-Type");
    } else if (config.headers) {
      delete (config.headers as Record<string, unknown>)["Content-Type"];
      delete (config.headers as Record<string, unknown>)["content-type"];
    }
  }

  const method = (config.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const key = resolveEtagResourceKey(config.url);
    const cachedEtag = key ? webEtagStore.get(key) : undefined;
    if (cachedEtag) {
      const headers = (config.headers ?? {}) as Record<string, unknown>;
      const existingRaw = headers["If-Match"] ?? headers["if-match"];
      const existing = normalizeEtag(existingRaw);
      const existingVer = parseVersionNumber(existing);
      const cachedVer = parseVersionNumber(cachedEtag);
      // Upgrade stale If-Match if ETag store already observed a newer version from a prior mutation
      if (!existing || (existingVer !== null && cachedVer !== null && cachedVer > existingVer)) {
        if (typeof (config.headers as { set?: (k: string, v: string) => void })?.set === "function") {
          (config.headers as { set: (k: string, v: string) => void }).set("If-Match", cachedEtag);
        } else {
          headers["If-Match"] = cachedEtag;
        }
      }
    }
  }
  return config;
});

browserHttpClient.interceptors.response.use(
  (response) => {
    const key = resolveEtagResourceKey(response.config.url);
    const etag = normalizeEtag(response.headers?.["etag"] ?? response.headers?.["ETag"]);
    if (key && etag) {
      webEtagStore.set(key, etag);
    }
    return response;
  },
  async (error: AxiosError) => {
    const status = error.response?.status;
    const key = resolveEtagResourceKey(error.config?.url);
    if (key && (status === 412 || status === 428)) {
      webEtagStore.delete(key);
    }
    const cfg = error.config as (AxiosRequestConfig & { _retriedAuth?: boolean }) | undefined;
    if (status === 401 && cfg && !cfg._retriedAuth) {
      cfg._retriedAuth = true;
      const refreshed = await refreshBrowserSessionOnce();
      if (refreshed) {
        return browserHttpClient.request(cfg);
      }
    }
    return Promise.reject(error);
  }
);

export function gatewayHeaders(opts?: {
  version?: number;
  personal?: boolean;
  scope?: "personal" | "organization";
  organizationId?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (opts?.scope) {
    headers["x-homecare-scope"] = opts.scope;
  } else if (opts?.personal) {
    headers["x-homecare-scope"] = "personal";
  }
  if (opts?.organizationId) {
    headers["X-Organization-Id"] = opts.organizationId;
  }
  if (typeof opts?.version === "number") {
    headers["If-Match"] = `"v${opts.version}"`;
  }
  return headers;
}

/**
 * Browser HTTP transport for Client Components via Next.js `/api/gateway` BFF proxy.
 * Server Components MUST continue using `gatewayFetch` (Native Fetch) in `gateway-client.ts`.
 */
export async function requestGateway<T>(
  config: AxiosRequestConfig
): Promise<T> {
  try {
    const res = await browserHttpClient.request<ApiResponse<T>>(config);
    if (res.status === 204 || res.data == null || (res.data as unknown) === "") {
      return undefined as T;
    }
    return unwrapApiResponse(res.data);
  } catch (err) {
    if (err instanceof GatewayApiError) {
      throw err;
    }
    if (err instanceof AxiosError) {
      const payload = err.response?.data as Partial<ApiResponse<unknown>> | undefined;
      if (payload && typeof payload === "object" && "message" in payload) {
        throw new GatewayApiError({
          message: payload.message || `Gateway HTTP ${err.response?.status ?? 500}`,
          status: payload.code || err.response?.status || 500,
          errorCode: payload.errorCode,
          traceId: payload.traceId,
          fieldErrors: payload.errors,
        });
      }
      throw new GatewayApiError({
        message: err.message || "Không thể kết nối tới HomeCare API Gateway",
        status: err.response?.status ?? 502,
        errorCode: err.response ? undefined : "GATEWAY_UNAVAILABLE",
      });
    }
    throw err;
  }
}
