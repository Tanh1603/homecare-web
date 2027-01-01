import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/shared/lib/supabase/server";
import {
  shouldAttachOrganizationHeader,
  type HomeCareScope,
} from "@/shared/api/org-header-policy";

const ACTIVE_ORG_COOKIE = "hc_active_org_id";

async function proxyToGateway(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const totalStart = performance.now();
  const { path } = await context.params;
  const targetPath = `/${path.join("/")}${request.nextUrl.search}`;
  const baseUrl =
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8080/api/v1";
  const targetUrl = `${baseUrl.replace(/\/$/, "")}${targetPath}`;

  const authStart = performance.now();
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const authDur = (performance.now() - authStart).toFixed(1);
    return NextResponse.json(
      {
        success: false,
        code: 401,
        errorCode: "UNAUTHENTICATED",
        message: "Unauthorized",
        data: null,
      },
      {
        status: 401,
        headers: { "Server-Timing": `auth;dur=${authDur}` },
      }
    );
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const authDur = (performance.now() - authStart).toFixed(1);

  const cookieStore = await cookies();
  const activeOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;

  const headers = new Headers();
  headers.set(
    "Content-Type",
    request.headers.get("content-type") || "application/json"
  );
  headers.set(
    "X-Correlation-Id",
    request.headers.get("x-correlation-id") ||
      `web-${crypto.randomUUID()}`.slice(0, 64)
  );
  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }
  const rawScope = request.headers.get("x-homecare-scope")?.toLowerCase();
  const explicitScope: HomeCareScope | undefined =
    rawScope === "personal" || rawScope === "organization" ? rawScope : undefined;
  const attachOrg = shouldAttachOrganizationHeader(
    request.method,
    targetPath,
    explicitScope
  );
  const explicitOrgId = request.headers.get("x-organization-id");
  const resolvedOrgId = attachOrg ? explicitOrgId || activeOrgId : undefined;
  if (resolvedOrgId) {
    headers.set("X-Organization-Id", resolvedOrgId);
  }
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  const ifMatch = request.headers.get("if-match");
  if (ifMatch) {
    headers.set("If-Match", ifMatch);
  }
  const acceptHeader = request.headers.get("accept");
  if (acceptHeader) {
    headers.set("Accept", acceptHeader);
  }
  const lastEventId = request.headers.get("last-event-id");
  if (lastEventId) {
    headers.set("Last-Event-ID", lastEventId);
  }

  const contentType = request.headers.get("content-type") ?? "";
  let body: BodyInit | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const isTextLike =
      !contentType ||
      /(json|text|xml|x-www-form-urlencoded)/i.test(contentType);
    if (isTextLike) {
      const text = await request.text();
      if (text) body = text;
    } else {
      const buffer = await request.arrayBuffer();
      if (buffer.byteLength > 0) body = buffer;
    }
  }

  try {
    const upstreamStart = performance.now();
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
    });
    const upstreamDur = (performance.now() - upstreamStart).toFixed(1);
    const totalDur = (performance.now() - totalStart).toFixed(1);

    const isNullBodyStatus =
      upstream.status === 204 ||
      upstream.status === 205 ||
      upstream.status === 304;
    const responseHeaders = new Headers();
    responseHeaders.set(
      "Server-Timing",
      `auth;dur=${authDur}, upstream;dur=${upstreamDur}, total;dur=${totalDur}`
    );
    const upstreamContentType = upstream.headers.get("content-type");
    if (!isNullBodyStatus) {
      responseHeaders.set(
        "Content-Type",
        upstreamContentType || "application/json"
      );
    } else if (upstreamContentType) {
      responseHeaders.set("Content-Type", upstreamContentType);
    }
    for (const headerName of ["etag", "x-correlation-id", "content-disposition"]) {
      const val = upstream.headers.get(headerName);
      if (val) {
        responseHeaders.set(headerName, val);
      }
    }
    if (isNullBodyStatus) {
      return new NextResponse(null, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }
    if (
      upstreamContentType?.toLowerCase().includes("text/event-stream") &&
      upstream.body
    ) {
      responseHeaders.set("Content-Type", "text/event-stream; charset=utf-8");
      responseHeaders.set("Cache-Control", "no-cache, no-transform");
      responseHeaders.set("Connection", "keep-alive");
      responseHeaders.set("X-Accel-Buffering", "no");
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 502,
        errorCode: "GATEWAY_UNAVAILABLE",
        message: "Không thể kết nối tới HomeCare API Gateway",
        data: null,
        timestamp: new Date().toISOString(),
      },
      { status: 502 }
    );
  }
}

export const GET = proxyToGateway;
export const POST = proxyToGateway;
export const PUT = proxyToGateway;
export const PATCH = proxyToGateway;
export const DELETE = proxyToGateway;
