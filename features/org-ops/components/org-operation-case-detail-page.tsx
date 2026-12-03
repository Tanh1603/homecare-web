"use client";

import { Button } from "@/shared/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import type { OperationCase } from "../lib/operation-cases";
import { OrgOperationCaseDetail } from "./org-operation-case-detail";

export function OrgOperationCaseDetailPage({
  organizationId,
  serviceCase,
  selectedBookingId,
}: {
  organizationId: string;
  serviceCase: OperationCase;
  selectedBookingId?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleSelectBooking = React.useCallback(
    (bookingId: string | null) => {
      const next = new URLSearchParams(searchParams?.toString());
      if (bookingId === null) {
        next.delete("appointment");
      } else {
        next.set("appointment", bookingId);
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/org/operations">
            <ArrowLeft className="h-4 w-4" />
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
