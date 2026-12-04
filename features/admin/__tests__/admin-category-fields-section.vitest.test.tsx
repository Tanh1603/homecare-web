import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminCategoryFieldsSection } from "../components/admin-category-fields-section";
import { adminHttpApi } from "../api/admin.http";

vi.mock("../api/admin.http", () => ({
  adminHttpApi: {
    listCategoryFields: vi.fn(),
    createCategoryField: vi.fn(),
    updateCategoryField: vi.fn(),
    updateCategoryFieldStatus: vi.fn(),
    reorderCategoryFields: vi.fn(),
  },
}));

function renderSection(categoryId: string | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminCategoryFieldsSection categoryId={categoryId} />
    </QueryClientProvider>
  );
}

describe("AdminCategoryFieldsSection", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("prompts to save new category before defining dynamic fields", () => {
    renderSection(null);
    expect(
      screen.getByText(/Lưu danh mục trước để cấu hình các trường thuộc tính động/i)
    ).toBeTruthy();
  });

  it("lists category fields and creates a new numeric field", async () => {
    vi.mocked(adminHttpApi.listCategoryFields).mockResolvedValue([
      {
        id: "f-1",
        categoryId: "cat-1",
        code: "ac_type",
        label: "Loại máy lạnh",
        fieldType: "SELECT",
        required: false,
        filterable: true,
        active: true,
        displayOrder: 1,
        options: [{ value: "WALL_SPLIT", label: "Treo tường" }],
        version: 0,
      },
    ]);
    vi.mocked(adminHttpApi.createCategoryField).mockResolvedValue({
      id: "f-2",
      categoryId: "cat-1",
      code: "capacity_btu",
      label: "Công suất tối đa",
      fieldType: "NUMBER",
      required: true,
      filterable: true,
      active: true,
      displayOrder: 2,
      unit: "BTU",
      minValue: 9000,
      maxValue: 60000,
      options: [],
      version: 0,
    });

    renderSection("cat-1");

    await waitFor(() => {
      expect(screen.getByText("Loại máy lạnh")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Thêm trường/i }));
    fireEvent.change(screen.getByLabelText(/Mã trường/i), {
      target: { value: "capacity_btu" },
    });
    fireEvent.change(screen.getByLabelText(/Nhãn hiển thị/i), {
      target: { value: "Công suất tối đa" },
    });
    fireEvent.change(screen.getByLabelText(/Kiểu dữ liệu/i), {
      target: { value: "NUMBER" },
    });
    fireEvent.change(screen.getByLabelText(/Đơn vị/i), {
      target: { value: "BTU" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu trường/i }));

    await waitFor(() => {
      expect(adminHttpApi.createCategoryField).toHaveBeenCalledWith(
        "cat-1",
        expect.objectContaining({
          code: "capacity_btu",
          label: "Công suất tối đa",
          fieldType: "NUMBER",
          unit: "BTU",
        })
      );
    });
  });
});
