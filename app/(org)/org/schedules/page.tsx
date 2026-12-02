import { redirect } from "next/navigation";

export default async function OrgSchedulesPage() {
  redirect("/org/workforce?view=calendar");
}
