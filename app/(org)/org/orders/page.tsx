import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";

export default async function OrgOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; tab?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const supportsCommerce =
    ctx.activeOrganization.type === "COMMERCE" ||
    ctx.activeOrganization.type === "BOTH";
  if (!supportsCommerce) {
    redirect("/org");
  }

  const sp = await searchParams;
  const params = new URLSearchParams({
    tab: sp.tab === "products" ? "products" : "orders",
  });
  if (sp.page?.trim()) params.set("page", sp.page.trim());
  redirect(`/org/commerce?${params.toString()}`);
}
