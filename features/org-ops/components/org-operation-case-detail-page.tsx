"use client";

import { Button } from "@/shared/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { resolveSafeOperationsReturnHref, type OperationCase } from "../lib/operation-cases";
import { OrgOperationCaseDetail } from "./org-operation-case-detail";

export function OrgOperationCaseDetailPage({
  organizationId,
  serviceCase,
  selectedBookingId,
  returnHref,
}: {
  organizationId: string;
  serviceCase: OperationCase;
  selectedBookingId?: string | null;
  returnHref?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const safeReturnHref = React.useMemo(
    () => returnHref ?? resolveSafeOperationsReturnHref(searchParams?.get("returnTo")),
    [returnHref, searchParams]
  );

  const handleSelectBooking = React.useCallback(
    (bookingId: string | null) => {
      const next = new URLSearchParams(searchParams?.toString());
      if (bookingId === null) {
        next.delete("appointment");
      } else {
        next.set("appointment", bookingId);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <Button asChild variant="outline" size="sm">
          <Link href={safeReturnHref}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh sách hồ sơ
          </Link>
        </Button>
      </div>
      <OrgOperationCaseDetail
        key={serviceCase.key}
        organizationId={organizationId}
        serviceCase={serviceCase}
        selectedBookingId={selectedBookingId}
        onSelectBooking={handleSelectBooking}
      />
    </div>
  );
}
