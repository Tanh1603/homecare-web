import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
import { OrgServicesPanel } from "../components/org-services-panel";
import type { OrgServiceItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { requestGateway } from "@/shared/api/http-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    createService: vi.fn(),
    updateService: vi.fn(),
    replaceServiceCoverage: vi.fn(),
    deleteService: vi.fn(),
    listCurrentEligibility: vi.fn(),
  },
}));

vi.mock("@/shared/api/http-client", () => ({
  gatewayHeaders: () => ({ "x-homecare-scope": "personal" }),
  requestGateway: vi.fn(async ({ url }: { url: string }) => {
    switch (url) {
      case "/service-categories":
        return [
          {
            id: "cat-1",
            code: "AC_CLEANING_MAINTENANCE",
            name: "Vệ sinh & Bảo dưỡng máy lạnh",
            displayOrder: 1,
            active: true,
            requiresQualification: false,
            minWorkmanshipDays: 0,
            maxWorkmanshipDays: 30,
            defaultWorkmanshipDays: 14,
          },
          {
            id: "cat-2",
            code: "AC_REPAIR_INSTALL",
            name: "Sửa chữa & Lắp đặt máy lạnh",
            displayOrder: 2,
            active: true,
            requiresQualification: true,
            minWorkmanshipDays: 7,
            maxWorkmanshipDays: 90,
            defaultWorkmanshipDays: 30,
          },
          {
            id: "cat-3",
            code: "ELECTRICAL_REPAIR",
            name: "Sửa chữa điện dân dụng",
            displayOrder: 3,
            active: true,
            requiresQualification: true,
            minWorkmanshipDays: 7,
            maxWorkmanshipDays: 90,
            defaultWorkmanshipDays: 30,
          },
          {
            id: "cat-4",
            code: "PLUMBING",
            name: "Sửa chữa ống nước & Thiết bị vệ sinh",
            displayOrder: 4,
            active: true,
            requiresQualification: false,
            minWorkmanshipDays: 7,
            maxWorkmanshipDays: 90,
            defaultWorkmanshipDays: 30,
          },
          {
            id: "cat-5",
            code: "SOLAR_PANEL_CARE",
            name: "Bảo trì điện mặt trời",
            displayOrder: 5,
            active: true,
            requiresQualification: true,
            minWorkmanshipDays: 14,
            maxWorkmanshipDays: 180,
            defaultWorkmanshipDays: 30,
          },
        ];
      case "/locations/provinces":
        return [
          { officialCode: "01", name: "Thành phố Hà Nội" },
          { officialCode: "79", name: "Thành phố Hồ Chí Minh" },
        ];
      case "/locations/79/wards":
        return [{ officialCode: "26734", name: "Phường Sài Gòn" }];
      case "/locations/01/wards":
        return [{ officialCode: "00004", name: "Phường Ba Đình" }];
      case "/locations/26734":
        return { officialCode: "26734", name: "Phường Sài Gòn" };
      default:
        if (url.startsWith("/service-categories/") && url.endsWith("/fields")) {
          return [];
        }
        throw new Error(`Unexpected location endpoint ${url}`);
    }
  }),
}));

const sampleService: OrgServiceItem = {
  id: "svc-1",
  providerId: "prov-1",
  providerName: "Điện Lạnh Demo",
  name: "Sửa máy lạnh inverter",
  category: "AC_REPAIR_INSTALL",
  description: "Kiểm tra block và nạp gas",
  basePrice: 350000,
  priceType: "FIXED",
  inspectionFee: 0,
  estimatedDurationMinutes: 60,
  active: false,
  status: "INACTIVE",
};

describe("OrgServicesPanel", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders Vietnamese category label in table and syncs NativeSelect, warranty range, and live eligibility checklist in drawer", async () => {
    vi.mocked(orgOpsHttpApi.listCurrentEligibility).mockResolvedValue([
      {
        categoryId: "cat-2",
        categoryCode: "AC_REPAIR_INSTALL",
        categoryName: "Sửa chữa & Lắp đặt máy lạnh",
        riskLevel: "HIGH",
        active: true,
        requiresQualification: true,
        eligible: false,
        requirements: [
          {
            requirementId: "req-ac",
            credentialTypeId: "ctype-ac",
            credentialTypeCode: "REFRIGERATION_LICENSE",
            credentialTypeName: "Chứng chỉ hành nghề điện lạnh",
            targetScope: "ORGANIZATION",
            required: true,
            requiresExpiry: true,
            effectiveStatus: "PENDING",
            satisfied: false,
            statusReason: "Đang chờ Admin xét duyệt",
            documents: [],
          },
        ],
      },
      {
        categoryId: "cat-3",
        categoryCode: "ELECTRICAL_REPAIR",
        categoryName: "Sửa chữa điện dân dụng",
        riskLevel: "HIGH",
        active: true,
        requiresQualification: true,
        eligible: false,
        requirements: [
          {
            requirementId: "req-el",
            credentialTypeId: "ctype-el",
            credentialTypeCode: "ELECTRICAL_SAFETY_CERT",
            credentialTypeName: "Chứng chỉ an toàn điện",
            targetScope: "ORGANIZATION",
            required: true,
            requiresExpiry: true,
            effectiveStatus: "MISSING",
            satisfied: false,
            statusReason: "Chưa nộp hồ sơ",
            documents: [],
          },
        ],
      },
    ]);
    renderWithQuery(
      <OrgServicesPanel
        organizationId="org-1"
        initialServices={[sampleService]}
      />
    );

    expect(
      await screen.findByText("Sửa chữa & Lắp đặt máy lạnh")
    ).toBeInTheDocument();
    expect(await screen.findByText("Cần chứng chỉ")).toBeInTheDocument();
    expect((await screen.findAllByText("Chờ duyệt")).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Thêm dịch vụ/i }));

    const catSelect = screen.getByLabelText(/Danh mục/i) as HTMLSelectElement;
    expect(catSelect.tagName).toBe("SELECT");
    expect(catSelect.value).toBe("AC_CLEANING_MAINTENANCE");

    const warrantyInput = screen.getByLabelText(
      /Bảo hành tay nghề/i
    ) as HTMLInputElement;
    expect(warrantyInput.min).toBe("0");
    expect(warrantyInput.max).toBe("30");

    // Switch to high-risk category ELECTRICAL_REPAIR (min 7, max 90, requires qualification)
    fireEvent.change(warrantyInput, { target: { value: "0" } });
    fireEvent.change(catSelect, { target: { value: "ELECTRICAL_REPAIR" } });

    expect(warrantyInput.min).toBe("7");
    expect(warrantyInput.max).toBe("90");
    expect(warrantyInput.value).toBe("7");
    expect(
      screen.getByText("Chứng chỉ an toàn điện")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Chứng chỉ chuyên môn/i })).toHaveAttribute(
      "href",
      "/org/services?tab=qualifications#qualifications"
    );

    // Attempting to activate ineligible high-risk service is blocked on client
    fireEvent.change(screen.getByLabelText(/Tên dịch vụ/i), {
      target: { value: "Sửa điện test" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Giá niêm yết (VNĐ)" }), {
      target: { value: "200000" },
    });
    fireEvent.change(screen.getByLabelText(/Trạng thái hiển thị/i), {
      target: { value: "ACTIVE" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tạo dịch vụ/i }));
    expect(
      await screen.findByText(/Chưa đáp ứng đủ hồ sơ chứng chỉ hợp lệ để kích hoạt/i)
    ).toBeInTheDocument();
  });

  it("saves official ward and province codes, with coverage in place before activation", async () => {
    const createMock = vi.mocked(orgOpsHttpApi.createService);
    const replaceCovMock = vi.mocked(orgOpsHttpApi.replaceServiceCoverage);
    const updateMock = vi.mocked(orgOpsHttpApi.updateService);
    createMock.mockResolvedValue({
      ...sampleService,
      id: "svc-new",
      category: "PLUMBING",
      active: false,
      status: "INACTIVE",
    });
    replaceCovMock.mockResolvedValue([
      { locationCode: "26734", level: "WARD", active: true },
      { locationCode: "01", level: "PROVINCE", active: true },
    ]);
    updateMock.mockResolvedValue({
      ...sampleService,
      id: "svc-new",
      category: "PLUMBING",
      active: true,
      status: "ACTIVE",
    });

    renderWithQuery(<OrgServicesPanel organizationId="org-1" initialServices={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Thêm dịch vụ/i }));
    await screen.findByRole("option", { name: /Vệ sinh & Bảo dưỡng máy lạnh/i });
    fireEvent.change(screen.getByLabelText(/Danh mục/i), {
      target: { value: "AC_CLEANING_MAINTENANCE" },
    });

    fireEvent.change(screen.getByLabelText(/Tên dịch vụ/i), {
      target: { value: "Sửa ống nước gia đình" },
    });
    fireEvent.change(screen.getByLabelText(/Mô tả ngắn/i), {
      target: { value: "Kiểm tra, sửa chữa rò rỉ đường ống nước tận nhà" },
    });
    fireEvent.change(screen.getByLabelText(/Danh mục/i), {
      target: { value: "PLUMBING" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Giá niêm yết (VNĐ)" }), {
      target: { value: "250000" },
    });
    fireEvent.change(screen.getByLabelText(/Trạng thái hiển thị/i), {
      target: { value: "ACTIVE" },
    });

    // Submitting active=true with 0 coverage areas must fail client validation
    fireEvent.click(screen.getByRole("button", { name: /Tạo dịch vụ/i }));
    expect(
      await screen.findByText(/Cần ít nhất 1 khu vực phục vụ/i)
    ).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();

    // Changing the parent invalidates the uncommitted ward.
    const province = screen.getByLabelText("Tỉnh / Thành phố");
    const level = screen.getByLabelText("Cấp khu vực phục vụ");
    const addArea = screen.getByRole("button", { name: "Thêm khu vực" });
    await waitFor(() => expect(province).toBeEnabled());
    fireEvent.change(screen.getByLabelText(/Cấp khu vực phục vụ/i), {
      target: { value: "WARD" },
    });
    expect(screen.getByLabelText("Phường / Xã")).toBeDisabled();

    const openAndPick = async (input: HTMLElement, query: string, optionLabel: string) => {
      const trigger = input
        .closest('[data-slot="input-group"]')
        ?.querySelector('[data-slot="input-group-button"]') as HTMLElement | null;
      fireEvent.focus(input);
      if (trigger) {
        fireEvent.click(trigger);
      } else {
        fireEvent.click(input);
      }
      fireEvent.change(input, { target: { value: query } });
      fireEvent.click(await screen.findByRole("option", { name: optionLabel }));
    };

    await openAndPick(province, "ho chi minh", "Thành phố Hồ Chí Minh");

    const ward = screen.getByLabelText("Phường / Xã");
    await waitFor(() => expect(ward).toBeEnabled());
    await openAndPick(ward, "sai gon", "Phường Sài Gòn");
    expect(addArea).toBeEnabled();

    await openAndPick(province, "ha noi", "Thành phố Hà Nội");
    expect(addArea).toBeDisabled();
    await waitFor(() => expect(ward).toBeEnabled());
    expect(ward).toHaveValue("");
    const wardTrigger = ward
      .closest('[data-slot="input-group"]')
      ?.querySelector('[data-slot="input-group-button"]') as HTMLElement;
    fireEvent.click(wardTrigger);
    fireEvent.change(ward, { target: { value: "Phường" } });
    await screen.findByRole("option", { name: "Phường Ba Đình" });
    expect(screen.queryByRole("option", { name: "Phường Sài Gòn" })).toBeNull();

    await openAndPick(province, "Thành phố Hồ Chí Minh", "Thành phố Hồ Chí Minh");
    await waitFor(() => expect(ward).toBeEnabled());
    await openAndPick(ward, "Sài Gòn", "Phường Sài Gòn");
    fireEvent.click(addArea);
    expect(screen.getByRole("button", { name: "Xóa khu vực Phường Sài Gòn" })).toBeInTheDocument();

    fireEvent.change(level, { target: { value: "PROVINCE" } });
    await openAndPick(province, "Hà Nội", "Thành phố Hà Nội");
    fireEvent.click(addArea);
    expect(screen.getByRole("button", { name: "Xóa khu vực Thành phố Hà Nội" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Tạo dịch vụ/i }));

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith(
        "org-1",
        expect.objectContaining({ category: "PLUMBING", active: false })
      );
      expect(replaceCovMock).toHaveBeenCalledWith("org-1", "svc-new", [
        { locationCode: "26734", level: "WARD", active: true },
        { locationCode: "01", level: "PROVINCE", active: true },
      ]);
      expect(updateMock).toHaveBeenCalledWith(
        "org-1",
        "svc-new",
        expect.objectContaining({ category: "PLUMBING", active: true })
      );
    });
    expect(createMock).toHaveBeenCalledBefore(replaceCovMock);
    expect(replaceCovMock).toHaveBeenCalledBefore(updateMock);
    expect(requestGateway).toHaveBeenCalledWith(expect.objectContaining({
      url: "/locations/79/wards",
      headers: { "x-homecare-scope": "personal" },
    }));
  });

  it("clears a paid inspection amount when switching to free and sends zero on creation", async () => {
    const createMock = vi.mocked(orgOpsHttpApi.createService);
    createMock.mockResolvedValue(sampleService);
    renderWithQuery(<OrgServicesPanel organizationId="org-1" initialServices={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Thêm dịch vụ" }));
    await screen.findByRole("option", { name: /Vệ sinh & Bảo dưỡng máy lạnh/i });
    fireEvent.change(screen.getByLabelText(/Danh mục/i), {
      target: { value: "AC_CLEANING_MAINTENANCE" },
    });
    fireEvent.change(screen.getByLabelText(/Tên dịch vụ/i), {
      target: { value: sampleService.name },
    });
    fireEvent.change(screen.getByLabelText("Hình thức báo giá"), {
      target: { value: "QUOTE_REQUIRED" },
    });
    expect(screen.getByRole("spinbutton", { name: "Giá tham khảo (VNĐ)" })).toHaveValue(null);
    const policy = screen.getByLabelText("Chính sách phí khảo sát");
    const inspectionFee = { name: "Phí khảo sát (VNĐ)" };
    expect(screen.queryByRole("spinbutton", inspectionFee)).toBeNull();
    fireEvent.change(policy, { target: { value: "CREDIT_FULL" } });
    fireEvent.change(screen.getByRole("spinbutton", inspectionFee), { target: { value: "150000" } });
    fireEvent.change(policy, { target: { value: "NO_FEE" } });
    expect(screen.queryByRole("spinbutton", inspectionFee)).toBeNull();
    fireEvent.change(policy, { target: { value: "NON_CREDITABLE" } });
    expect(screen.getByRole("spinbutton", inspectionFee)).toHaveValue(null);
    fireEvent.change(policy, { target: { value: "NO_FEE" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo dịch vụ" }));

    await waitFor(() => expect(createMock).toHaveBeenCalledWith("org-1", expect.objectContaining({
      priceType: "QUOTE_REQUIRED",
      basePrice: 0,
      inspectionFeePolicy: "NO_FEE",
      inspectionFee: 0,
    })));
  });

  it("loads a saved ward name and deactivates before removing the last area", async () => {
    const activeService: OrgServiceItem = {
      ...sampleService,
      active: true,
      status: "ACTIVE",
      coverageAreas: [{ locationCode: "26734", level: "WARD", active: true }],
    };
    const updateMock = vi.mocked(orgOpsHttpApi.updateService);
    const replaceCovMock = vi.mocked(orgOpsHttpApi.replaceServiceCoverage);
    updateMock.mockResolvedValue(sampleService);
    replaceCovMock.mockResolvedValue([]);
    renderWithQuery(<OrgServicesPanel organizationId="org-1" initialServices={[activeService]} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Thao tác cho dịch vụ/i }), {
      key: "Enter",
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Chỉnh sửa dịch vụ" }));
    const remove = await screen.findByRole("button", { name: "Xóa khu vực Phường Sài Gòn" });
    fireEvent.change(screen.getByLabelText("Trạng thái hiển thị"), { target: { value: "INACTIVE" } });
    fireEvent.click(remove);
    fireEvent.click(screen.getByRole("button", { name: "Lưu cập nhật" }));

    await waitFor(() => expect(replaceCovMock).toHaveBeenCalledWith("org-1", "svc-1", []));
    expect(updateMock).toHaveBeenCalledWith("org-1", "svc-1", expect.objectContaining({ active: false }));
    expect(updateMock).toHaveBeenCalledBefore(replaceCovMock);
  });

  it("defaults category to empty string when no active categories exist instead of hardcoding", async () => {
    vi.mocked(orgOpsHttpApi.listCurrentEligibility).mockResolvedValue([]);
    const reqMock = vi.mocked(requestGateway);
    const origImpl = reqMock.getMockImplementation();
    reqMock.mockImplementation(async (cfg: { url?: string }) => {
      if (cfg.url === "/service-categories") return [];
      return origImpl ? origImpl(cfg as never) : [];
    });

    try {
      renderWithQuery(<OrgServicesPanel organizationId="org-1" initialServices={[]} />);
      fireEvent.click(screen.getByRole("button", { name: /Thêm dịch vụ/i }));

      const catSelect = screen.getByLabelText(/Danh mục/i) as HTMLSelectElement;
      expect(catSelect.value).toBe("");
      expect(screen.getByRole("option", { name: /Chọn danh mục/i })).toBeDisabled();
    } finally {
      if (origImpl) reqMock.mockImplementation(origImpl);
    }
  });
});
