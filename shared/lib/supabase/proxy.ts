import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  canAccessCustomerPortal,
  extractRolesFromJwt,
  isAdminRole,
  isTechnicianRole,
} from "@/shared/auth/roles";
import { resolveAuthRedirect } from "@/shared/auth/redirect";

const CUSTOMER_ONLY_PREFIXES = [
  "/cart",
  "/checkout",
  "/bookings",
  "/orders",
  "/appliances",
  "/ai",
  "/account",
];

const PROTECTED_PREFIXES = [
  "/admin",
  "/org",
  "/technician",
  ...CUSTOMER_ONLY_PREFIXES,
];

function isCustomerOnlyPath(pathname: string): boolean {
  return CUSTOMER_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function redirectWithCookies(
  target: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(target);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    if (isProtectedPath(request.nextUrl.pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  if (!user && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return redirectWithCookies(loginUrl, response);
  }

  if (
    user &&
    (pathname === "/login" ||
      pathname === "/register/org" ||
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/technician" ||
      pathname.startsWith("/technician/") ||
      isCustomerOnlyPath(pathname))
  ) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const jwtRoles = extractRolesFromJwt(session?.access_token);
    const appRoles = Array.isArray(user.app_metadata?.roles)
      ? (user.app_metadata.roles as string[])
      : [];
    const roles = Array.from(new Set([...jwtRoles, ...appRoles]));
    const admin = isAdminRole(roles);
    const tech = isTechnicianRole(roles);

    if ((pathname === "/admin" || pathname.startsWith("/admin/")) && !admin) {
      return redirectWithCookies(new URL("/unauthorized", request.url), response);
    }

    if ((pathname === "/technician" || pathname.startsWith("/technician/")) && !tech) {
      return redirectWithCookies(
        new URL("/unauthorized?reason=technician_required", request.url),
        response
      );
    }

    if (isCustomerOnlyPath(pathname) && !canAccessCustomerPortal(roles)) {
      return redirectWithCookies(
        new URL("/unauthorized?reason=customer_required", request.url),
        response
      );
    }

    if (pathname === "/login") {
      const targetPath = resolveAuthRedirect(request.nextUrl.searchParams.get("next"), roles);
      return redirectWithCookies(new URL(targetPath, request.url), response);
    }

    if (pathname === "/register/org" && admin) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = "/admin";
      adminUrl.search = "";
      return redirectWithCookies(adminUrl, response);
    }
  }

  return response;
}
