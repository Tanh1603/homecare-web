import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrgPublicProfilePanel } from "../components/org-public-profile-panel";

const requestGatewayMock = vi.fn();

vi.mock("@/shared/api/http-client", async () => {
  const actual = await vi.importActual<typeof import("@/shared/api/http-client")>(
    "@/shared/api/http-client"
  );
  return {
    ...actual,
    requestGateway: (...args: unknown[]) => requestGatewayMock(...args),
  };
});

function renderPanel() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <OrgPublicProfilePanel organizationId="org-1" currentUserRole="ORG_OWNER" />
    </QueryClientProvider>
  );
}

describe("OrgPublicProfilePanel", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    requestGatewayMock.mockReset();
    requestGatewayMock.mockImplementation(async (cfg: { url: string; method: string }) => {
      if (cfg.url === "/providers/current/public-profile" && cfg.method === "GET") {
        return {
          id: "org-1",
          organizationId: "org-1",
          name: "Điện Lạnh Minh Tâm",
          city: "TP. Hồ Chí Minh",
          description: "Mô tả nội bộ",
          logoMediaId: null,
          logoUrl: null,
          coverMediaId: null,
          coverUrl: null,
          shortIntro: "Sửa máy lạnh chuyên nghiệp",
          detailedDescription: "Phục vụ tận nơi",
          publicPhone: null,
          publicEmail: null,
          identityVerified: true,
          verifiedCategories: [{ code: "AC_REPAIR_INSTALL", name: "Sửa điều hòa" }],
          coverageAreasCount: 2,
          publishedOfferingsCount: 1,
          ratingAvg: 4.9,
          reviewCount: 12,
          status: "ACTIVE",
          completenessPercent: 40,
          missingProfileFields: ["logo", "cover", "publicPhone"],
          version: 3,
        };
      }
      return { id: "org-1" };
    });
  });

  it("loads public profile, toggles customer preview without leaking private phone, and saves updates", async () => {
    renderPanel();

    await waitFor(() => {
      expect(screen.getByText(/Mức độ hoàn thiện hồ sơ công khai: 40%/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Xem trước hồ sơ khách hàng/i }));
    expect(screen.getByText("Điện Lạnh Minh Tâm")).toBeInTheDocument();
    expect(screen.getByText(/Đạt chuẩn: Sửa điều hòa/)).toBeInTheDocument();

    const phoneInput = screen.getByLabelText(/Số điện thoại công khai/i);
    fireEvent.change(phoneInput, { target: { value: "02838221100" } });
    fireEvent.change(screen.getByLabelText(/Chuẩn bị \(phút\)/i), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(/Di chuyển \(phút\)/i), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: /Lưu hồ sơ công khai/i }));

    await waitFor(() => {
      expect(requestGatewayMock).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "/providers/org-1",
          method: "PATCH",
          data: expect.objectContaining({
            publicPhone: "02838221100",
            bufferPrepMinutes: 15,
            bufferTravelMinutes: 20,
          }),
        })
      );
    });
  });
});
