"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Users } from "lucide-react";
import type { OrgTechnicianItem } from "../api/org-ops.adapter";
import { OrgTechniciansPanel } from "./org-technicians-panel";
import { OrgScheduleCalendar } from "./org-schedule-calendar";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { cn } from "@/shared/lib/utils";

export function OrgWorkforceWorkspace({
  organizationId,
  activeView,
  selectedTechId = null,
  canManage,
  rosterTechnicians,
  rosterPagination,
  calendarTechnicians,
}: {
  organizationId: string;
  activeView: "roster" | "calendar";
  selectedTechId?: string | null;
  canManage: boolean;
  rosterTechnicians: OrgTechnicianItem[];
  rosterPagination: { page: number; totalPages: number; totalItems: number };
  calendarTechnicians: OrgTechnicianItem[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateUrl = React.useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams?.toString() ?? "");
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const urlView = searchParams?.get("view");
  const currentView: "roster" | "calendar" =
    urlView === "calendar"
      ? "calendar"
      : urlView === "roster"
        ? "roster"
        : activeView;
  const currentTechId = searchParams?.get("techId") ?? selectedTechId;

  const switchView = React.useCallback(
    (nextView: "roster" | "calendar") => {
      updateUrl({
        view: nextView,
        techId: null,
        page: null,
      });
    },
    [updateUrl]
  );

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Chế độ xem nhân sự và lịch làm việc"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={currentView === "roster"}
          onClick={() => switchView("roster")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            currentView === "roster"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <Users className="h-3.5 w-3.5" />
          Đội ngũ kỹ thuật viên ({rosterPagination.totalItems})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={currentView === "calendar"}
          onClick={() => switchView("calendar")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            currentView === "calendar"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Lịch làm việc toàn đội
        </button>
      </div>

      {currentView === "roster" ? (
        <div className="space-y-6">
          <OrgTechniciansPanel
            organizationId={organizationId}
            initialTechnicians={rosterTechnicians}
            selectedTechnicianId={currentTechId}
            onSelectTechnician={(id) =>
              updateUrl({ view: "roster", techId: id })
            }
            onOpenCalendar={() => switchView("calendar")}
          />
          <ServerPagination
            page={rosterPagination.page}
            totalPages={rosterPagination.totalPages}
            totalItems={rosterPagination.totalItems}
            basePath="/org/workforce"
            searchParams={{ view: "roster" }}
          />
        </div>
      ) : (
        <OrgScheduleCalendar
          organizationId={organizationId}
          canManage={canManage}
          initialTechnicians={calendarTechnicians}
        />
      )}
    </div>
  );
}
