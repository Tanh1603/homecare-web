import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useUiStore } from "@/shared/store/ui-store";
import { warrantiesHttpApi } from "../api/warranties.http";
import { AdminWarrantiesPanel } from "../components/admin-warranties-panel";
import { OrgWarrantyClaimsPanel } from "../components/org-warranty-claims-panel";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("AdminWarrantiesPanel", () => {
  beforeEach(() => {
    useUiStore.getState().resetUiStore();
  });

  it("renders device warranty verification queue and claims tab counts", () => {
    renderWithQuery(
      <AdminWarrantiesPanel
        initialWarranties={[
          {
            id: "11111111-1111-1111-1111-111111111111",
            source: "MANUAL",
            providerName: "Daikin VN",
            status: "ACTIVE",
            warrantyCategory: "PRODUCT_MANUFACTURER",
            warrantyIssuer: "MANUFACTURER",
            verificationStatus: "UNVERIFIED",
            createdAt: "2026-11-28T00:00:00Z",
          },
        ]}
        initialClaims={[
          {
            id: "22222222-2222-2222-2222-222222222222",
            requesterProfileId: "cust-1",
            warrantyCategory: "WORKMANSHIP",
            warrantyIssuer: "PROVIDER",
            issueDescription: "Leaking pipe",
            warrantyEvidenceRefs: [],
            authorizationEvidenceRefs: [],
            claimStatus: "SUBMITTED",
            warrantyVerificationStatus: "UNVERIFIED",
            authorizationVerificationStatus: "UNVERIFIED",
            validityStatus: "ACTIVE",
            reportedAt: "2026-11-28T00:00:00Z",
            providerNoResponse: true,
            createdAt: "2026-11-28T00:00:00Z",
          },
        ]}
      />
    );

    expect(screen.getByText("Daikin VN")).toBeTruthy();
    expect(screen.getByText(/Bảo hành thiết bị \(1\)/)).toBeTruthy();
    expect(screen.getByText(/Yêu cầu bảo hành \/ SLA \(1\)/)).toBeTruthy();
  });
});

describe("OrgWarrantyClaimsPanel data states and human copy", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders a loading skeleton, shows ErrorState with retry on network failure, and recovers on retry", async () => {
    let rejectOnce = true;
    const listSpy = vi
      .spyOn(warrantiesHttpApi, "orgListClaims")
      .mockImplementation(async () => {
        if (rejectOnce) {
          rejectOnce = false;
          throw new Error("Mất kết nối máy chủ");
        }
        return [
          {
            id: "clm-1",
            requesterProfileId: "cust-1",
            warrantyCategory: "WORKMANSHIP",
            warrantyIssuer: "PROVIDER",
            issueDescription: "Máy lạnh còn chảy nước sau vệ sinh",
            warrantyEvidenceRefs: [],
            authorizationEvidenceRefs: [],
            claimStatus: "SUBMITTED",
            warrantyVerificationStatus: "UNVERIFIED",
            authorizationVerificationStatus: "UNVERIFIED",
            validityStatus: "ACTIVE",
            reportedAt: "2026-12-01T00:00:00Z",
            providerNoResponse: false,
            createdAt: "2026-12-01T00:00:00Z",
          },
        ];
      });

    const { container } = renderWithQuery(<OrgWarrantyClaimsPanel organizationId="org-1" />);

    expect(container.querySelector('[aria-busy="true"], [data-slot="skeleton"]')).toBeTruthy();

    expect(
      await screen.findByText(/Không thể tải danh sách yêu cầu bảo hành/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Chưa có yêu cầu bảo hành nào/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Thử lại/i }));

    expect(await screen.findByText(/Máy lạnh còn chảy nước sau vệ sinh/i)).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).not.toMatch(/\b(D-05|D-14|D-30|REWORK)\b/);
  });

  it("shows EmptyState only when query succeeds with an empty list", async () => {
    vi.spyOn(warrantiesHttpApi, "orgListClaims").mockResolvedValue([]);

    renderWithQuery(<OrgWarrantyClaimsPanel organizationId="org-1" />);

    expect(await screen.findByText(/Chưa có yêu cầu bảo hành nào/i)).toBeInTheDocument();
  });
});
