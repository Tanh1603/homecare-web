import { redirect } from "next/navigation";

export default async function OrgTechniciansPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; techId?: string }>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams({ view: "roster" });
  if (sp.techId?.trim()) params.set("techId", sp.techId.trim());
  if (sp.page?.trim()) params.set("page", sp.page.trim());
  redirect(`/org/workforce?${params.toString()}`);
}
