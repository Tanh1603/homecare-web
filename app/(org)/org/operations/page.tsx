import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { gatewayFetch } from "@/shared/api/gateway-client";
import { extractPageItems } from "@/shared/api/api-envelope";
import { orgOpsApi, type OrgServiceRequestItem } from "@/features/org-ops/api/org-ops.adapter";
import {
  BOOKING_PURPOSE_OPTIONS,
  BOOKING_STATUS_OPTIONS,
  OrgOperationsWorkspace,
} from "@/features/org-ops/components/org-operations-workspace";
import { PageHeader } from "@/shared/ui/page-header";

export default async function OrgOperationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    selected?: string;
    page?: string;
    status?: string;
    purpose?: string;
    queue?: string;
  }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const sp = await searchParams;
  const activeTab = sp.tab === "bookings" ? "bookings" : "requests";
  const selectedId = sp.selected?.trim() || null;
  const requestedPage = Number(sp.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const bookingStatus =
    sp.status && Object.hasOwn(BOOKING_STATUS_OPTIONS, sp.status) ? sp.status : undefined;
  const bookingPurpose =
    sp.purpose && Object.hasOwn(BOOKING_PURPOSE_OPTIONS, sp.purpose) ? sp.purpose : undefined;
  const bookingQueue =
    sp.queue === "history" || sp.queue === "all" ? sp.queue : "active";

  const orgId = ctx.activeOrganization.organizationId;

  let requests: OrgServiceRequestItem[] = [];
  let requestsError: string | null = null;
  const requestsPromise = gatewayFetch<
    OrgServiceRequestItem[] | { items?: OrgServiceRequestItem[] }
  >("/service-requests?page=1&size=50", { organizationId: orgId })
    .then((raw) => {
      requests = extractPageItems<OrgServiceRequestItem>(raw);
    })
    .catch((err) => {
      requests = [];
      requestsError =
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách yêu cầu dịch vụ.";
    });

  const bookingsPromise = orgOpsApi.listBookingsPage(orgId, page, 20, {
    status: bookingStatus,
    purpose: bookingPurpose,
    historical: bookingQueue === "all" ? undefined : bookingQueue === "history",
  });

  const [, bookingsPage] = await Promise.all([requestsPromise, bookingsPromise]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vận hành dịch vụ"
        description="Tiếp nhận yêu cầu, phát hành báo giá, điều phối kỹ thuật viên và theo dõi tiến độ lịch hẹn trên cùng một không gian."
      />
      <OrgOperationsWorkspace
        organizationId={orgId}
        activeTab={activeTab}
        selectedId={selectedId}
        initialRequests={requests}
        requestsError={requestsError}
        initialBookings={bookingsPage.items}
        bookingsPagination={bookingsPage.pagination}
        bookingQueue={bookingQueue}
        bookingPurpose={bookingPurpose}
        bookingStatus={bookingStatus}
      />
    </div>
  );
}
