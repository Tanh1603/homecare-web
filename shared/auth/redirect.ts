import { hasOrgPortalRole, isAdminRole, isCustomerRole, isTechnicianRole } from "./roles";

export const ORGANIZATION_SIGNUP_URL = "/login?mode=signup&next=/register/org";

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
  const customer = isCustomerRole(roles);

  const safeNext = getSafeAuthNext(next);
  if (safeNext) {
    const pathname = safeNext.split(/[?#]/, 1)[0];
    const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
    const isTechPath = pathname === "/technician" || pathname.startsWith("/technician/");
    if (isAdminPath && !admin) {
      return tech ? "/technician" : org ? "/org" : "/";
    }
    if (isTechPath && !tech) {
      return admin ? "/admin" : org ? "/org" : "/";
    }
    return safeNext;
  }

  if (admin) return "/admin";
  if (org) return "/org";
  if (tech) return "/technician";
  if (customer) return "/";
  return "/";
}
