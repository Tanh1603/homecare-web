import {
  canAccessCustomerPortal,
  hasOrgPortalRole,
  isAdminRole,
  isCustomerRole,
  isTechnicianRole,
} from "./roles";

export const ORGANIZATION_SIGNUP_URL = "/login?mode=signup&next=/register/org";

const CUSTOMER_ONLY_PREFIXES = [
  "/cart",
  "/checkout",
  "/bookings",
  "/orders",
  "/appliances",
  "/ai",
  "/account",
];

function isCustomerOnlyPath(pathname: string): boolean {
  return CUSTOMER_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function defaultLandingForRoles(roles: string[]): string {
  if (isAdminRole(roles)) return "/admin";
  if (isTechnicianRole(roles)) return "/technician";
  if (hasOrgPortalRole(roles)) return "/org";
  if (isCustomerRole(roles)) return "/";
  return "/";
}

export function getSafeAuthNext(next: string | null): string | null {
  if (!next?.startsWith("/")) return null;

  const origin = "https://homecare.invalid";
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin || next.startsWith("//") || url.pathname.startsWith("//")) {
      return null;
    }
    if (url.pathname === "/login" || url.pathname === "/login/") return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function resolveAuthRedirect(next: string | null, roles: string[]): string {
  const admin = isAdminRole(roles);
  const tech = isTechnicianRole(roles);
  const org = hasOrgPortalRole(roles);
  const fallback = defaultLandingForRoles(roles);

  const safeNext = getSafeAuthNext(next);
  if (safeNext) {
    const pathname = safeNext.split(/[?#]/, 1)[0];
    const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
    const isTechPath = pathname === "/technician" || pathname.startsWith("/technician/");
    const isOrgPath = pathname === "/org" || pathname.startsWith("/org/");

    if (isAdminPath && !admin) return fallback;
    if (isTechPath && !tech) return fallback;
    if (isOrgPath && !org) return fallback;
    if (isCustomerOnlyPath(pathname) && !canAccessCustomerPortal(roles)) return fallback;
    return safeNext;
  }

  return fallback;
}
