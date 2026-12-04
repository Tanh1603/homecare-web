import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TechnicianFormDrawer } from "../components/technician-form-drawer";
import type { OrgTechnicianItem } from "../api/org-ops.adapter";

const updateTechnicianMock = vi.fn();
const listTechCredentialsMock = vi.fn().mockResolvedValue([]);
const listTechEligibilityMock = vi.fn().mockResolvedValue([
  {
    categoryId: "cat-1",
    categoryCode: "AC_REPAIR_INSTALL",
    categoryName: "Sửa chữa & Lắp đặt máy lạnh",
    riskLevel: "HIGH",
    active: true,
    requiresQualification: true,
    eligible: false,
    requirements: [
      {
        requirementId: "req-tech-1",
        credentialTypeId: "ctype-tech-1",
        credentialTypeCode: "TECH_HVAC_CERT",
        credentialTypeName: "Chứng chỉ thợ điện lạnh",
        targetScope: "TECHNICIAN",
        required: true,
        requiresExpiry: true,
        effectiveStatus: "NOT_SUBMITTED",
        satisfied: false,
        statusReason: "Chưa nộp chứng chỉ KTV",
        documents: [],
      },
    ],
  },
]);

vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    updateTechnician: (...args: unknown[]) => updateTechnicianMock(...args),
    listOrgTechnicianCredentials: (...args: unknown[]) => listTechCredentialsMock(...args),
    listOrgTechnicianEligibility: (...args: unknown[]) => listTechEligibilityMock(...args),
  },
}));

vi.mock("@/shared/api/http-client", () => ({
  gatewayHeaders: () => ({ "x-homecare-scope": "personal" }),
  requestGateway: vi.fn(async ({ url }: { url: string }) => {
    if (url === "/service-categories") {
      return [
        {
          id: "cat-1",
          code: "AC_REPAIR_INSTALL",
          name: "Sửa chữa & Lắp đặt máy lạnh",
          displayOrder: 1,
          active: true,
          requiresQualification: true,
          minWorkmanshipDays: 7,
          maxWorkmanshipDays: 90,
          defaultWorkmanshipDays: 30,
        },
        {
          id: "cat-2",
          code: "SOLAR_PANEL_CARE",
          name: "Bảo trì điện mặt trời",
          displayOrder: 2,
          active: true,
          requiresQualification: false,
          minWorkmanshipDays: 7,
          maxWorkmanshipDays: 90,
          defaultWorkmanshipDays: 30,
        },
      ];
    }
    throw new Error(`Unexpected endpoint ${url}`);
  }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("TechnicianFormDrawer", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("loads active categories from API and preserves existing inactive specialty removal", async () => {
    const existingTech: OrgTechnicianItem = {
      id: "tech-1",
      profileId: "tech-sub-1",
      fullName: "Nguyễn Văn A",
      phone: "0901234567",
      specialties: ["OLD_INACTIVE_CAT"],
      specialty: "OLD_INACTIVE_CAT",
      experienceYears: 5,
      rating: 5,
      status: "ACTIVE",
    };

    updateTechnicianMock.mockResolvedValue({
      ...existingTech,
      specialties: ["SOLAR_PANEL_CARE"],
    });

    const onCloseSpy = vi.fn();
    renderWithQuery(
      <TechnicianFormDrawer
        organizationId="org-1"
        open={true}
        editTarget={existingTech}
        onClose={onCloseSpy}
        onSaved={vi.fn()}
      />
    );

    // Existing legacy specialty stays visible with remove button
    const removeLegacy = await screen.findByRole("button", {
      name: /Bỏ .*OLD_INACTIVE_CAT/i,
    });
    fireEvent.click(removeLegacy);

    const trigger = document.querySelector('[data-slot="input-group-button"]') as HTMLElement;
    expect(trigger).toBeTruthy();
    await waitFor(async () => {
      fireEvent.click(trigger);
      expect(await screen.findByText("Bảo trì điện mặt trời")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Bảo trì điện mặt trời"));

    // Embedded technician qualifications panel renders required technician credentials
    expect(await screen.findByText("Chứng chỉ hành nghề Kỹ thuật viên")).toBeInTheDocument();
    expect(await screen.findByText("Chứng chỉ thợ điện lạnh")).toBeInTheDocument();

    // Dirtying embedded credential draft keeps drawer open after saving technician profile
    const expiryInput = screen.getByLabelText(/Ngày hết hạn/i);
    fireEvent.change(expiryInput, { target: { value: "2028-12-31" } });

    fireEvent.click(screen.getByRole("button", { name: /Lưu cập nhật/i }));
    await waitFor(() => {
      expect(updateTechnicianMock).toHaveBeenCalledWith(
        "org-1",
        "tech-1",
        expect.objectContaining({
          specialties: ["SOLAR_PANEL_CARE"],
        })
      );
    });
    expect(onCloseSpy).not.toHaveBeenCalled();
  });
});
