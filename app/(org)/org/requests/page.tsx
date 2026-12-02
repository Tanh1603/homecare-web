import { redirect } from "next/navigation";

export default async function OrgRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string; page?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams({ tab: "requests" });
  if (sp.selected?.trim()) params.set("selected", sp.selected.trim());
  if (sp.page?.trim()) params.set("page", sp.page.trim());
  if (sp.status?.trim()) params.set("status", sp.status.trim());
  redirect(`/org/operations?${params.toString()}`);
}
