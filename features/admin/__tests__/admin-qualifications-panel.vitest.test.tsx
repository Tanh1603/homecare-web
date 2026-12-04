import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminQualificationsPanel } from "../components/admin-qualifications-panel";
import { adminHttpApi } from "../api/admin.http";
import type { CredentialItem } from "@/shared/api/service-categories";

vi.mock("@/features/admin/api/admin.http", () => ({
  adminHttpApi: {
    adminListProviderCredentials: vi.fn(),
    adminListProviderTechnicianCredentials: vi.fn(),
    adminListProviderEligibility: vi.fn(),
    adminVerifyCredential: vi.fn(),
    adminListCredentialHistory: vi.fn(),
  },
}));

vi.mock("@/features/admin/components/admin-category-lookup", () => ({
  useAdminCategoryLookup: () => new Map(),
}));

vi.mock("@/shared/ui/evidence-documents-list", () => ({
  EvidenceDocumentsList: ({ value }: { value: string }) => (
    <div data-testid="evidence-docs">{value}</div>
  ),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const pendingCred: CredentialItem = {
  id: "cred-1",
  ownerType: "ORGANIZATION",
  ownerId: "org-1",
  credentialTypeId: "ctype-1",
  credentialTypeCode: "ELECTRICAL_SAFETY_CERT",
  credentialTypeName: "Chứng chỉ an toàn điện",
  expiresAt: "2027-12-31T23:59:59Z",
  status: "PENDING",
  effectiveStatus: "PENDING",
  requiredByCategoryCodes: ["ELECTRICAL_REPAIR"],
  documents: [
    {
      id: "doc-1",
      mediaId: "media-1",
      objectKey: "orgs/1/elec.pdf",
      bucket: "private-docs",
      fileName: "elec.pdf",
    },
  ],
  createdAt: "2026-12-03T00:00:00Z",
  updatedAt: "2026-12-03T00:00:00Z",
};

const expiredEmptyCred: CredentialItem = {
  ...pendingCred,
  id: "cred-2",
  credentialTypeId: "ctype-2",
  credentialTypeCode: "GAS_APPLIANCE_SAFETY_CERT",
  credentialTypeName: "Chứng nhận an toàn gas",
  expiresAt: "2025-01-01T00:00:00Z",
  status: "VERIFIED",
  effectiveStatus: "EXPIRED",
  documents: [],
};

describe("AdminQualificationsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders eligibility summary, disables approve on expired/empty docs, and verifies valid credentials", async () => {
    vi.mocked(adminHttpApi.adminListProviderCredentials).mockResolvedValue([
      pendingCred,
      expiredEmptyCred,
    ]);
    vi.mocked(adminHttpApi.adminListProviderTechnicianCredentials).mockResolvedValue([
      {
        technicianId: "tech-1",
        fullName: "KTV Nguyễn Văn Minh",
        profileId: "tech-sub-1",
        status: "ACTIVE",
        specialties: ["ELECTRICAL_REPAIR"],
        credentials: [
          {
            ...pendingCred,
            id: "tech-cred-1",
            ownerType: "TECHNICIAN",
            ownerId: "tech-1",
            credentialTypeId: "ctype-tech-1",
            credentialTypeCode: "TECH_ELECTRIC_CARD",
            credentialTypeName: "Thẻ thợ điện",
          },
        ],
      },
    ]);
    vi.mocked(adminHttpApi.adminListProviderEligibility).mockResolvedValue([
      {
        categoryId: "cat-1",
        categoryCode: "ELECTRICAL_REPAIR",
        categoryName: "Sửa chữa điện dân dụng",
        riskLevel: "HIGH",
        active: true,
        requiresQualification: true,
        eligible: false,
        requirements: [],
      },
    ]);
    vi.mocked(adminHttpApi.adminVerifyCredential).mockResolvedValue({
      ...pendingCred,
      status: "VERIFIED",
      effectiveStatus: "VERIFIED",
    });

    renderWithQuery(<AdminQualificationsPanel organizationId="org-1" />);

    expect(await screen.findByText("Chứng chỉ an toàn điện")).toBeInTheDocument();
    expect(screen.getByText("Chưa đạt")).toBeInTheDocument();
    expect(screen.getByText("Hết hạn")).toBeInTheDocument();

    const approveButtons = screen.getAllByRole("button", { name: "Duyệt" });
    expect(approveButtons[0]).toBeEnabled();
    expect(approveButtons[1]).toBeDisabled();

    fireEvent.click(approveButtons[0]);
    await waitFor(() => {
      expect(adminHttpApi.adminVerifyCredential).toHaveBeenCalledWith("cred-1", {
        decision: "VERIFIED",
        reason: undefined,
      });
    });

    vi.mocked(adminHttpApi.adminListCredentialHistory).mockResolvedValue([
      {
        id: "hist-1",
        credentialId: "cred-1",
        eventType: "EXPIRED",
        status: "VERIFIED",
        reason: "Chứng chỉ đã hết hạn hiệu lực.",
        documents: [{ id: "doc-1", fileName: "elec.pdf" }],
        occurredAt: "2026-12-03T10:00:00Z",
      },
    ]);
    const historyToggles = screen.getAllByRole("button", {
      name: /Lịch sử xét duyệt/,
    });
    fireEvent.click(historyToggles[0]);
    expect(await screen.findByText("Chứng chỉ đã hết hạn hiệu lực.")).toBeInTheDocument();
    expect(screen.getByText(/Tệp \(1\): elec\.pdf/)).toBeInTheDocument();

    // Verify grouped technician credentials section & approve technician credential
    expect(await screen.findByText("KTV Nguyễn Văn Minh")).toBeInTheDocument();
    expect(screen.getByText("Thẻ thợ điện")).toBeInTheDocument();
    const updatedApproveButtons = screen.getAllByRole("button", { name: "Duyệt" });
    fireEvent.click(updatedApproveButtons[2]);
    await waitFor(() => {
      expect(adminHttpApi.adminVerifyCredential).toHaveBeenCalledWith("tech-cred-1", {
        decision: "VERIFIED",
        reason: undefined,
      });
    });
  });

  it("renders error alert with retry button when loading technician credentials fails", async () => {
    vi.mocked(adminHttpApi.adminListProviderCredentials).mockResolvedValue([]);
    vi.mocked(adminHttpApi.adminListProviderEligibility).mockResolvedValue([]);
    vi.mocked(adminHttpApi.adminListProviderTechnicianCredentials)
      .mockRejectedValueOnce(new Error("Lỗi tải chứng chỉ KTV"))
      .mockResolvedValueOnce([]);

    renderWithQuery(<AdminQualificationsPanel organizationId="org-1" />);

    expect(await screen.findByText("Lỗi tải chứng chỉ KTV")).toBeInTheDocument();
    expect(screen.queryByText(/Tổ chức chưa có kỹ thuật viên nào được đăng ký/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(
      await screen.findByText(/Tổ chức chưa có kỹ thuật viên nào được đăng ký/i)
    ).toBeInTheDocument();
  });
});
