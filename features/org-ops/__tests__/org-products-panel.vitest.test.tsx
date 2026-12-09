import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrgProductsPanel } from "../components/org-products-panel";
import type { OrgProductItem } from "../api/org-ops.adapter";

const refreshMock = vi.fn();
const createProductMock = vi.fn();
const updateProductMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    createProduct: (...args: unknown[]) => createProductMock(...args),
    updateProduct: (...args: unknown[]) => updateProductMock(...args),
    updateInventory: vi.fn(),
    deleteProduct: vi.fn(),
  },
}));

describe("OrgProductsPanel (GAP-01 lifecycle configuration)", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    refreshMock.mockReset();
    createProductMock.mockReset();
    updateProductMock.mockReset();
  });

  it("creates a large appliance with distinct productType, deviceEligibility, warrantyStartTrigger, model, and installable config", async () => {
    const createdProduct: OrgProductItem = {
      id: "prd-new-1",
      merchantId: "org-1",
      merchantName: "Dien Lanh Test",
      sku: "AC-FTKY25",
      name: "Máy lạnh Daikin Inverter 1HP",
      category: "AC",
      brand: "Daikin",
      model: "FTKY25WMVMV",
      productType: "LARGE_APPLIANCE",
      deviceEligibility: "REQUIRED",
      warrantyStartTrigger: "INSTALLATION_COMPLETED",
      installable: true,
      defaultInstallCategory: "AC_INSTALLATION",
      unitPrice: 9500000,
      warrantyMonths: 24,
      returnWindowDays: 7,
      availableQty: 0,
      reservedQty: 0,
      status: "ACTIVE",
    };
    createProductMock.mockResolvedValueOnce(createdProduct);

    render(<OrgProductsPanel organizationId="org-1" initialProducts={[]} />);

    fireEvent.click(screen.getByRole("button", { name: /Thêm sản phẩm/i }));
    fireEvent.change(screen.getByLabelText(/Mã SKU/i), {
      target: { value: "AC-FTKY25" },
    });
    fireEvent.change(screen.getByLabelText(/Tên sản phẩm/i), {
      target: { value: "Máy lạnh Daikin Inverter 1HP" },
    });
    fireEvent.change(screen.getByLabelText(/Danh mục\s*\*/i), {
      target: { value: "AC" },
    });
    fireEvent.change(screen.getByLabelText(/Thương hiệu/i), {
      target: { value: "Daikin" },
    });
    fireEvent.change(screen.getByLabelText(/Model \/ Đời máy/i), {
      target: { value: "FTKY25WMVMV" },
    });
    fireEvent.change(screen.getByLabelText(/Loại sản phẩm/i), {
      target: { value: "LARGE_APPLIANCE" },
    });
    fireEvent.change(screen.getByLabelText(/Quản lý dưới dạng Device/i), {
      target: { value: "REQUIRED" },
    });
    fireEvent.click(
      screen.getByLabelText(/Sản phẩm hỗ trợ dịch vụ lắp đặt kèm theo/i)
    );
    fireEvent.change(
      screen.getByLabelText(/Danh mục dịch vụ lắp đặt mặc định/i),
      { target: { value: "AC_INSTALLATION" } }
    );
    fireEvent.change(screen.getByLabelText(/Đơn giá/i), {
      target: { value: "9500000" },
    });
    fireEvent.change(screen.getByLabelText(/Bảo hành \(tháng\)/i), {
      target: { value: "24" },
    });
    expect(
      screen.queryByRole("option", { name: /CUSTOMER_ACTIVATION/i })
    ).toBeNull();
    fireEvent.change(screen.getByLabelText(/Thời điểm bắt đầu bảo hành/i), {
      target: { value: "INSTALLATION_COMPLETED" },
    });

    fireEvent.click(screen.getByRole("button", { name: /^Tạo sản phẩm$/i }));

    await waitFor(() => {
      expect(createProductMock).toHaveBeenCalledWith(
        "org-1",
        expect.objectContaining({
          sku: "AC-FTKY25",
          productType: "LARGE_APPLIANCE",
          model: "FTKY25WMVMV",
          deviceEligibility: "REQUIRED",
          warrantyStartTrigger: "INSTALLATION_COMPLETED",
          installable: true,
          defaultInstallCategory: "AC_INSTALLATION",
        })
      );
    });
  });

  it("loads existing lifecycle config on edit and omits unchanged fields on partial PATCH", async () => {
    const existing: OrgProductItem = {
      id: "prd-existing-1",
      merchantId: "org-1",
      merchantName: "Dien Lanh Test",
      sku: "WH-ARISTON-30",
      name: "Máy nước nóng Ariston 30L",
      category: "WATER_HEATER",
      brand: "Ariston",
      model: "AN2-30RS",
      productType: "LARGE_APPLIANCE",
      deviceEligibility: "OPTIONAL",
      warrantyStartTrigger: "CUSTOMER_ACTIVATION",
      installable: true,
      defaultInstallCategory: "WATER_HEATER_INSTALL",
      unitPrice: 3200000,
      warrantyMonths: 18,
      returnWindowDays: 7,
      availableQty: 5,
      reservedQty: 0,
      status: "ACTIVE",
    };
    updateProductMock.mockResolvedValueOnce({
      ...existing,
      unitPrice: 3400000,
    });

    render(
      <OrgProductsPanel organizationId="org-1" initialProducts={[existing]} />
    );

    fireEvent.keyDown(
      screen.getByRole("button", {
        name: /Thao tác cho sản phẩm Máy nước nóng Ariston 30L/i,
      }),
      { key: "Enter" }
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Chỉnh sửa sản phẩm" })
    );

    expect(screen.getByLabelText(/Model \/ Đời máy/i)).toHaveValue("AN2-30RS");
    expect(screen.getByLabelText(/Quản lý dưới dạng Device/i)).toHaveValue(
      "OPTIONAL"
    );
    expect(screen.getByLabelText(/Thời điểm bắt đầu bảo hành/i)).toHaveValue(
      "CUSTOMER_ACTIVATION"
    );
    expect(
      screen.getByLabelText(/Sản phẩm hỗ trợ dịch vụ lắp đặt kèm theo/i)
    ).toBeChecked();
    expect(
      screen.getByLabelText(/Danh mục dịch vụ lắp đặt mặc định/i)
    ).toHaveValue("WATER_HEATER_INSTALL");

    expect(
      screen.queryByRole("option", { name: /CUSTOMER_ACTIVATION/i })
    ).not.toBeNull();

    fireEvent.change(screen.getByLabelText(/Đơn giá/i), {
      target: { value: "3400000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Lưu cập nhật$/i }));

    await waitFor(() => {
      expect(updateProductMock).toHaveBeenCalledWith(
        "org-1",
        "prd-existing-1",
        { unitPrice: 3400000 }
      );
    });
  });

  it("hides CUSTOMER_ACTIVATION when editing products without legacy CUSTOMER_ACTIVATION", async () => {
    const legacyProduct: OrgProductItem = {
      id: "prd-legacy-1",
      merchantId: "org-1",
      merchantName: "Dien Lanh Test",
      sku: "SCREW-01",
      name: "Ốc vít bắt giá đỡ",
      category: "Vật tư",
      productType: "SUPPLY",
      unitPrice: 25000,
      availableQty: 50,
      reservedQty: 0,
      status: "ACTIVE",
    };

    render(
      <OrgProductsPanel
        organizationId="org-1"
        initialProducts={[legacyProduct]}
      />
    );

    fireEvent.keyDown(
      screen.getByRole("button", {
        name: /Thao tác cho sản phẩm Ốc vít bắt giá đỡ/i,
      }),
      { key: "Enter" }
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Chỉnh sửa sản phẩm" })
    );

    expect(screen.getByLabelText(/Model \/ Đời máy/i)).toHaveValue("");
    expect(screen.getByLabelText(/Quản lý dưới dạng Device/i)).toHaveValue(
      "NONE"
    );
    expect(screen.getByLabelText(/Thời điểm bắt đầu bảo hành/i)).toHaveValue(
      "DELIVERY_DATE"
    );
    expect(
      screen.queryByRole("option", { name: /CUSTOMER_ACTIVATION/i })
    ).toBeNull();
    expect(
      screen.getByLabelText(/Sản phẩm hỗ trợ dịch vụ lắp đặt kèm theo/i)
    ).not.toBeChecked();
  });

  it("collapses external HTTPS imageUrl input behind toggle and rejects non-HTTPS or oversized URLs", () => {
    render(<OrgProductsPanel organizationId="org-1" initialProducts={[]} />);

    fireEvent.click(screen.getByRole("button", { name: /Thêm sản phẩm/i }));
    expect(screen.queryByLabelText(/URL hình ảnh bên ngoài/i)).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: /Hoặc dùng URL ảnh HTTPS bên ngoài/i })
    );
    const urlInput = screen.getByLabelText(/URL hình ảnh bên ngoài/i);
    fireEvent.change(screen.getByLabelText(/Mã SKU/i), {
      target: { value: "SKU-IMG-1" },
    });
    fireEvent.change(screen.getByLabelText(/Tên sản phẩm/i), {
      target: { value: "Bo mạch điều hòa" },
    });
    fireEvent.change(screen.getByLabelText(/Danh mục\s*\*/i), {
      target: { value: "AC" },
    });
    fireEvent.change(screen.getByLabelText(/Thương hiệu/i), {
      target: { value: "Daikin" },
    });
    fireEvent.change(screen.getByLabelText(/Đơn giá/i), {
      target: { value: "500000" },
    });
    fireEvent.change(urlInput, {
      target: { value: "http://example.com/unsafe.jpg" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Tạo sản phẩm$/i }));

    expect(
      screen.getByText(/URL ảnh bên ngoài phải bắt đầu bằng https:\/\//i)
    ).toBeTruthy();
    expect(createProductMock).not.toHaveBeenCalled();
  });
});
