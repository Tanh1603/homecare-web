import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { ThemeProvider } from "@/shared/ui/theme-provider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/organizations",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/shared/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: { signOut: vi.fn() },
  }),
}));

describe("AdminShell consolidated navigation", () => {
  it("omits standalone /admin/technicians link from Admin sidebar", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    render(
      <ThemeProvider>
        <AdminShell userEmail="admin@homecare.com">
          <div>content</div>
        </AdminShell>
      </ThemeProvider>
    );
    const links = screen
      .getAllByRole("link")
      .map((el) => el.getAttribute("href"));
    expect(links).toContain("/admin/organizations");
    expect(links).not.toContain("/admin/technicians");
  });
});
