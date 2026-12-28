import { redirect } from "next/navigation";

export default function OrgProductsRedirectPage() {
  redirect("/org/commerce?tab=products");
}
