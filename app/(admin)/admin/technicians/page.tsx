import { redirect } from "next/navigation";

export default async function AdminTechniciansPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string }>;
}) {
  const sp = await searchParams;
  const orgId = sp.orgId?.trim();
  if (orgId) {
    redirect(`/admin/organizations/${encodeURIComponent(orgId)}/technicians`);
  }
  redirect("/admin/organizations");
}
