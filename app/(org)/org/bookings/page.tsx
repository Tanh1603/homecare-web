import { redirect } from "next/navigation";

export default async function OrgBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    selected?: string;
    page?: string;
    status?: string;
    purpose?: string;
    queue?: string;
  }>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams({ tab: "bookings" });
  if (sp.selected?.trim()) params.set("selected", sp.selected.trim());
  if (sp.page?.trim()) params.set("page", sp.page.trim());
  if (sp.status?.trim()) params.set("status", sp.status.trim());
  if (sp.purpose?.trim()) params.set("purpose", sp.purpose.trim());
  if (sp.queue?.trim()) params.set("queue", sp.queue.trim());
  redirect(`/org/operations?${params.toString()}`);
}
