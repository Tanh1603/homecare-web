import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "../ui/data-table";

interface RowItem {
  id: string;
  name: string;
}

const COLUMNS: DataTableColumn<RowItem>[] = [
  { accessorKey: "id", header: "Mã" },
  { accessorKey: "name", header: "Tên" },
];

describe("DataTable responsive & table semantics", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders table headers with scope=col on desktop viewports", () => {
    render(
      <DataTable
        hideSearch
        serverSide
        data={[{ id: "1", name: "Dịch vụ A" }]}
        columns={COLUMNS}
        renderMobileCard={(row) => <div>Card: {row.name}</div>}
      />
    );

    const headers = screen.getAllByRole("columnheader");
    expect(headers).toHaveLength(2);
    for (const th of headers) {
      expect(th.getAttribute("scope")).toBe("col");
    }
    expect(screen.queryByTestId("data-table-mobile-cards")).toBeNull();
  });

  it("switches to renderMobileCard on mobile viewports (<768px)", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });

    try {
      render(
        <DataTable
          hideSearch
          serverSide
          data={[{ id: "1", name: "Dịch vụ A" }]}
          columns={COLUMNS}
          renderMobileCard={(row) => <article>Card: {row.name}</article>}
        />
      );

      expect(screen.getByTestId("data-table-mobile-cards")).toBeTruthy();
      expect(screen.getByText("Card: Dịch vụ A")).toBeTruthy();
      expect(screen.queryByRole("table")).toBeNull();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});
