export const WEB_ADMIN_ROLE = "ADMIN" as const;
export const WEB_ORG_ROLES = [
  "ORGANIZATION",
  "PROVIDER",
  "MERCHANT",
] as const;
export const CUSTOMER_ROLE = "CUSTOMER" as const;
export const TECHNICIAN_ROLE = "TECHNICIAN" as const;

export const ROLE_LABELS: Readonly<Record<string, string>> = {
  CUSTOMER: "Khách hàng",
  TECHNICIAN: "Kỹ thuật viên",
  ORGANIZATION: "Đối tác",
  PROVIDER: "Nhà cung cấp dịch vụ",
  MERCHANT: "Cửa hàng thiết bị",
  ADMIN: "Quản trị viên",
};

export function formatRoleLabel(role: string): string {
  return ROLE_LABELS[role.trim().toUpperCase()] ?? role;
}

export type WebRole =
  | typeof WEB_ADMIN_ROLE
  | (typeof WEB_ORG_ROLES)[number]
  | typeof CUSTOMER_ROLE
  | typeof TECHNICIAN_ROLE;

export interface PortalOption {
  id: "customer" | "technician" | "org" | "admin";
  label: string;
  href: string;
}

interface JwtPayload {
  sub?: string;
  email?: string;
  user_roles?: string[];
  roles?: string[];
  app_metadata?: {
    user_roles?: string[];
    roles?: string[];
  };
  realm_access?: {
    roles?: string[];
  };
}

function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + "=".repeat(padLength);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(base64, "base64").toString("utf8");
  }
  return atob(base64);
}

/**
 * Mirrors JwtRoleParser.kt in homecare-mobile so web and mobile resolve
 * Supabase/Keycloak JWT claims identically.
 */
export function extractRolesFromJwt(token?: string | null): string[] {
  if (!token) return [];
  const parts = token.split(".");
  if (parts.length < 2) return [];

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    const roles = new Set<string>();
    payload.user_roles?.forEach((r) => roles.add(r));
    payload.roles?.forEach((r) => roles.add(r));
    payload.app_metadata?.user_roles?.forEach((r) => roles.add(r));
    payload.app_metadata?.roles?.forEach((r) => roles.add(r));
    payload.realm_access?.roles?.forEach((r) => roles.add(r));
    return Array.from(roles);
  } catch {
    return [];
  }
}

export function isAdminRole(roles: string[]): boolean {
  return roles.includes(WEB_ADMIN_ROLE);
}

export function hasOrgPortalRole(roles: string[]): boolean {
  return roles.some((r) =>
    (WEB_ORG_ROLES as readonly string[]).includes(r)
  );
}

export function isCustomerRole(roles: string[]): boolean {
  return roles.includes(CUSTOMER_ROLE);
}

/**
 * Matches backend Cart/Customer RBAC: allows explicit CUSTOMER (including multi-role)
 * and fresh default signups with no roles assigned yet; rejects Technician-only,
 * Admin-only, and Organization-only accounts.
 */
export function canAccessCustomerPortal(roles: string[]): boolean {
  return roles.length === 0 || isCustomerRole(roles);
}

export function isTechnicianRole(roles: string[]): boolean {
  return roles.includes(TECHNICIAN_ROLE);
}

export function getAvailablePortals(roles: string[]): PortalOption[] {
  const portals: PortalOption[] = [];
  if (isCustomerRole(roles)) {
    portals.push({ id: "customer", label: "Khách hàng", href: "/" });
  }
  if (isTechnicianRole(roles)) {
    portals.push({ id: "technician", label: "Kỹ thuật viên", href: "/technician" });
  }
  if (hasOrgPortalRole(roles)) {
    portals.push({ id: "org", label: "Đối tác", href: "/org" });
  }
  if (isAdminRole(roles)) {
    portals.push({ id: "admin", label: "Quản trị", href: "/admin" });
  }
  if (portals.length === 0) {
    portals.push({ id: "customer", label: "Khách hàng", href: "/" });
  }
  return portals;
}

/**
 * Retained for backward compatibility with callers checking non-admin/non-org roles.
 * CUSTOMER and TECHNICIAN are now supported directly on Web.
 */
export function isMobileOnlyRole(_roles: string[]): boolean {
  void _roles;
  return false;
}
