"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { OrgTechnicianItem } from "../api/org-ops.adapter";
import { OrgScheduleCalendar } from "./org-schedule-calendar";

export function OrgWorkforceWorkspace({
  organizationId,
  selectedTechId = null,
  initialSelectedTechnician,
  canManage,
  rosterTechnicians,
}: {
  organizationId: string;
  selectedTechId?: string | null;
  initialSelectedTechnician: OrgTechnicianItem | null;
  canManage: boolean;
  rosterTechnicians: OrgTechnicianItem[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const techId = params?.get("techId") ?? selectedTechId;
  function select(id: string | null) {
    const next = new URLSearchParams(params?.toString());
    next.delete("view");
    if (id) next.set("techId", id);
    else next.delete("techId");
    router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }
  return (
    <OrgScheduleCalendar
      organizationId={organizationId}
      canManage={canManage}
      rosterTechnicians={rosterTechnicians}
      initialSelectedTechnician={initialSelectedTechnician}
      selectedTechnicianId={techId}
      onSelectTechnician={select}
    />
  );
}
