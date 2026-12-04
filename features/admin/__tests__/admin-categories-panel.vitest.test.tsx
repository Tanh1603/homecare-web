import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminCategoriesPanel } from "@/features/admin/components/admin-categories-panel";
import { adminHttpApi } from "@/features/admin/api/admin.http";
import { GatewayApiError } from "@/shared/api/api-envelope";
import type { AdminServiceCategoryItem } from "@/shared/api/service-categories";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/features/admin/api/admin.http", () => ({
  adminHttpApi: {
    listServiceCategories: vi.fn(),
    createServiceCategory: vi.fn(),
    updateServiceCategory: vi.fn(),
    updateServiceCategoryStatus: vi.fn(),
    listCredentialTypes: vi.fn().mockResolvedValue([
      {
        id: "ctype-1",
        code: "ELECTRICAL_SAFETY_CERT",
        name: "Chứng chỉ an toàn điện",
        defaultTargetScope: "ORGANIZATION",
        defaultRequiresExpiry: true,
        active: true,
        linkedRequirementCount: 1,
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
    ]),
    createCredentialType: vi.fn(),
  },
}));

vi.mock("@/shared/ui/file-uploader", () => ({
  FileUploader: ({
    onChange,
    onUploadingChange,
  }: {
    onChange: (v: string) => void;
    onUploadingChange?: (busy: boolean) => void;
  }) => (
    <div data-testid="mock-file-uploader">
      <button
        type="button"
        onClick={() =>
          onChange(
            JSON.stringify([
              {
                mediaId: "media-cat-1",
                documentType: "PUBLIC_IMAGE",
                fileName: "cat.webp",
                objectKey: "public-catalog/PUBLIC_IMAGE/cat.webp",
                bucket: "public-catalog",
                publicUrl: "https://cdn.example/public-catalog/cat.webp",
              },
            ])
          )
        }
      >
        Mock Upload Thumbnail
      </button>
      <button type="button" onClick={() => onUploadingChange?.(true)}>
        Mock Start Upload
      </button>
      <button type="button" onClick={() => onUploadingChange?.(false)}>
        Mock Finish Upload
      </button>
    </div>
  ),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const sampleCategories: AdminServiceCategoryItem[] = [
  {
    id: "cat-1",
    code: "AC_CLEANING_MAINTENANCE",
    name: "Vệ sinh & Bảo dưỡng máy lạnh",
    description: "Vệ sinh định kỳ",
    thumbnailMediaId: null,
    thumbnailUrl: null,
    iconName: "wind",
    displayOrder: 1,
    active: true,
    requiresQualification: false,
    minWorkmanshipDays: 0,
    maxWorkmanshipDays: 30,
    defaultWorkmanshipDays: 14,
    version: 2,
    offeringCount: 5,
    qualificationCount: 0,
    referenced: true,
    createdAt: "2026-12-03T00:00:00Z",
    updatedAt: "2026-12-03T00:00:00Z",
  },
  {
    id: "cat-2",
    code: "LEGACY_GAS",
    name: "Sửa bếp gas cũ",
    description: "Ngừng nhận mới",
    thumbnailMediaId: null,
    thumbnailUrl: null,
    iconName: "flame",
    displayOrder: 9,
    active: false,
    requiresQualification: true,
    minWorkmanshipDays: 7,
    maxWorkmanshipDays: 90,
    defaultWorkmanshipDays: 30,
    offeringCount: 1,
    qualificationCount: 1,
    referenced: true,
    createdAt: "2026-12-03T00:00:00Z",
    updatedAt: "2026-12-03T00:00:00Z",
  },
];

describe("AdminCategoriesPanel", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders categories without delete button, filters, and toggles status", async () => {
    vi.mocked(adminHttpApi.listServiceCategories).mockResolvedValue({
      items: sampleCategories,
      pagination: { page: 1, size: 20, totalItems: 2, totalPages: 1 },
    });
    vi.mocked(adminHttpApi.updateServiceCategoryStatus).mockResolvedValue({
      ...sampleCategories[0],
      active: false,
    });

    renderWithQuery(<AdminCategoriesPanel />);

    expect(
      await screen.findByText("Vệ sinh & Bảo dưỡng máy lạnh")
    ).toBeInTheDocument();
    expect(screen.getByText("AC_CLEANING_MAINTENANCE")).toBeInTheDocument();
    expect(screen.getByText("Sửa bếp gas cũ")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /xóa danh mục/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /xóa/i })).toBeNull();

    // Filter by status
    fireEvent.change(screen.getByLabelText("Lọc trạng thái danh mục"), {
      target: { value: "ACTIVE" },
    });
    await waitFor(() => {
      expect(adminHttpApi.listServiceCategories).toHaveBeenCalledWith(
        expect.objectContaining({ active: true })
      );
    });

    // Deactivate via row action (wait for filtered query to settle)
    const rowMenus = await screen.findAllByRole("button", {
      name: /Thao tác cho danh mục/i,
    });
    fireEvent.keyDown(rowMenus[0], { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Tạm ngưng/i }));

    await waitFor(() => {
      expect(adminHttpApi.updateServiceCategoryStatus).toHaveBeenCalledWith("cat-1", false, 2);
    });
  });

  it("creates category with thumbnail upload and keeps code immutable on edit", async () => {
    vi.mocked(adminHttpApi.listServiceCategories).mockResolvedValue({
      items: sampleCategories,
      pagination: { page: 1, size: 20, totalItems: 2, totalPages: 1 },
    });
    vi.mocked(adminHttpApi.createServiceCategory).mockResolvedValue({
      ...sampleCategories[0],
      id: "cat-new",
      code: "SMART_LOCK",
      name: "Khóa thông minh",
      thumbnailMediaId: "media-cat-1",
      thumbnailUrl: "https://cdn.example/public-catalog/cat.webp",
    });
    vi.mocked(adminHttpApi.updateServiceCategory).mockResolvedValue({
      ...sampleCategories[0],
      name: "Vệ sinh máy lạnh Pro",
    });

    renderWithQuery(<AdminCategoriesPanel />);
    await screen.findByText("Vệ sinh & Bảo dưỡng máy lạnh");

    fireEvent.click(screen.getByRole("button", { name: /Thêm danh mục/i }));

    fireEvent.change(screen.getByLabelText(/Mã danh mục/i), {
      target: { value: "smart_lock" },
    });
    fireEvent.change(screen.getByLabelText(/Tên danh mục/i), {
      target: { value: "Khóa thông minh" },
    });

    // Upload in progress disables submit
    fireEvent.click(screen.getByRole("button", { name: "Mock Start Upload" }));
    expect(screen.getByRole("button", { name: /Tạo danh mục/i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Mock Finish Upload" }));
    fireEvent.click(screen.getByRole("button", { name: "Mock Upload Thumbnail" }));

    fireEvent.click(screen.getByRole("button", { name: /Tạo danh mục/i }));

    await waitFor(() => {
      expect(adminHttpApi.createServiceCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "SMART_LOCK",
          name: "Khóa thông minh",
          thumbnailMediaId: "media-cat-1",
          thumbnailUrl: "https://cdn.example/public-catalog/cat.webp",
        })
      );
    });

    // Edit existing category -> code input is disabled (immutable)
    const editButtons = screen.getAllByRole("button", { name: "Chỉnh sửa" });
    fireEvent.click(editButtons[0]);

    const codeInput = screen.getByLabelText(/Mã danh mục/i) as HTMLInputElement;
    expect(codeInput).toBeDisabled();
    expect(codeInput.value).toBe("AC_CLEANING_MAINTENANCE");

    fireEvent.change(screen.getByLabelText(/Tên danh mục/i), {
      target: { value: "Vệ sinh máy lạnh Pro" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(adminHttpApi.updateServiceCategory).toHaveBeenCalledWith(
        "cat-1",
        expect.objectContaining({ name: "Vệ sinh máy lạnh Pro", version: 2 })
      );
    });
  });

  it("supports quick-creating credential type, risk level selection, policy preview, and technician publish guard", async () => {
    vi.mocked(adminHttpApi.listServiceCategories).mockResolvedValue({
      items: sampleCategories,
      pagination: { page: 1, size: 20, totalItems: 2, totalPages: 1 },
    });
    vi.mocked(adminHttpApi.createCredentialType).mockResolvedValue({
      id: "ctype-new",
      code: "SOLAR_SAFE",
      name: "An toàn điện mặt trời",
      defaultTargetScope: "ORGANIZATION",
      defaultRequiresExpiry: true,
      active: true,
      linkedRequirementCount: 0,
      createdAt: "2026-12-03T00:00:00Z",
      updatedAt: "2026-12-03T00:00:00Z",
    });
    vi.mocked(adminHttpApi.createServiceCategory).mockResolvedValue({
      ...sampleCategories[0],
      id: "cat-solar",
      code: "SOLAR_PANEL_CARE",
      name: "Lắp đặt & bảo trì điện mặt trời",
      riskLevel: "MEDIUM",
      active: false,
      requiresQualification: true,
    });

    renderWithQuery(<AdminCategoriesPanel />);
    await screen.findByText("Vệ sinh & Bảo dưỡng máy lạnh");

    fireEvent.click(screen.getByRole("button", { name: /Thêm danh mục/i }));
    await waitFor(() => expect(adminHttpApi.listCredentialTypes).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText(/Tên danh mục/i), {
      target: { value: "Lắp đặt & bảo trì điện mặt trời" },
    });
    fireEvent.change(screen.getByLabelText(/Mã danh mục/i), {
      target: { value: "SOLAR_PANEL_CARE" },
    });
    fireEvent.click(screen.getByLabelText("Trung bình"));

    // Quick-create credential type inline
    fireEvent.click(screen.getByRole("button", { name: /\+ Tạo loại chứng chỉ mới/i }));
    fireEvent.change(screen.getByLabelText(/Tên loại chứng chỉ/i), {
      target: { value: "An toàn điện mặt trời" },
    });
    fireEvent.change(screen.getByLabelText(/Mã loại chứng chỉ/i), {
      target: { value: "SOLAR_SAFE" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tạo & thêm vào danh mục/i }));

    await waitFor(() => {
      expect(adminHttpApi.createCredentialType).toHaveBeenCalledWith(
        expect.objectContaining({ code: "SOLAR_SAFE", name: "An toàn điện mặt trời" })
      );
    });

    // Switch requirement scope to TECHNICIAN while active=true -> publish guard warns & disables submit
    fireEvent.change(screen.getByLabelText("Phạm vi áp dụng yêu cầu 1"), {
      target: { value: "TECHNICIAN" },
    });
    expect(screen.getByText(/MVP-03\.3/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tạo danh mục/i })).toBeDisabled();

    // Preview policy
    fireEvent.click(screen.getByRole("button", { name: /Xem chính sách cấu hình/i }));
    expect(screen.getByText(/Tóm tắt chính sách danh mục/i)).toBeInTheDocument();

    // Switch category initial status to INACTIVE -> saving draft succeeds
    fireEvent.change(screen.getByLabelText(/Trạng thái ban đầu/i), {
      target: { value: "INACTIVE" },
    });
    expect(screen.getByRole("button", { name: /Tạo danh mục/i })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /Tạo danh mục/i }));

    await waitFor(() => {
      expect(adminHttpApi.createServiceCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "SOLAR_PANEL_CARE",
          riskLevel: "MEDIUM",
          active: false,
          requirements: [
            expect.objectContaining({
              credentialTypeId: "ctype-new",
              targetScope: "TECHNICIAN",
              required: true,
            }),
          ],
        })
      );
    });
  });

  it("handles 409 optimistic lock conflict without auto-retrying, preserves unsaved inputs, and reloads latest version on request", async () => {
    vi.mocked(adminHttpApi.listServiceCategories)
      .mockResolvedValueOnce({
        items: sampleCategories,
        pagination: { page: 1, size: 20, totalItems: 2, totalPages: 1 },
      })
      .mockResolvedValue({
        items: [
          {
            ...sampleCategories[0],
            name: "Bản từ admin khác",
            version: 5,
            policyVersion: 2,
          },
          sampleCategories[1],
        ],
        pagination: { page: 1, size: 20, totalItems: 2, totalPages: 1 },
      });

    vi.mocked(adminHttpApi.updateServiceCategory)
      .mockRejectedValueOnce(
        new GatewayApiError({
          message: "Conflict",
          status: 409,
          errorCode: "CONFLICT",
        })
      )
      .mockResolvedValueOnce({
        ...sampleCategories[0],
        name: "Bản gộp mới",
        version: 6,
      });

    renderWithQuery(<AdminCategoriesPanel />);
    await screen.findByText("Vệ sinh & Bảo dưỡng máy lạnh");

    const editButtons = screen.getAllByRole("button", { name: "Chỉnh sửa" });
    fireEvent.click(editButtons[0]);

    const nameInput = screen.getByLabelText(/Tên danh mục/i) as HTMLInputElement;
    fireEvent.change(nameInput, {
      target: { value: "Tên chưa lưu của tôi" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu thay đổi/i }));

    // 409 preserves unsaved input, displays Vietnamese conflict prompt, and never auto-retries
    expect(
      await screen.findByText(/Danh mục vừa được quản trị viên khác cập nhật/i)
    ).toBeInTheDocument();
    expect(nameInput.value).toBe("Tên chưa lưu của tôi");
    expect(adminHttpApi.updateServiceCategory).toHaveBeenCalledTimes(1);
    expect(adminHttpApi.updateServiceCategory).toHaveBeenCalledWith(
      "cat-1",
      expect.objectContaining({ version: 2 })
    );

    // Explicit user reload loads latest version (5) cleanly
    fireEvent.click(screen.getByRole("button", { name: /Tải lại dữ liệu mới nhất/i }));
    await waitFor(() => {
      expect((screen.getByLabelText(/Tên danh mục/i) as HTMLInputElement).value).toBe(
        "Bản từ admin khác"
      );
    });

    fireEvent.change(screen.getByLabelText(/Tên danh mục/i), {
      target: { value: "Bản gộp mới" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(adminHttpApi.updateServiceCategory).toHaveBeenNthCalledWith(
        2,
        "cat-1",
        expect.objectContaining({ name: "Bản gộp mới", version: 5 })
      );
    });
  });
});
