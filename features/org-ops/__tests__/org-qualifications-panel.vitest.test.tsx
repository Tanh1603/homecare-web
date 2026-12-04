import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { browserHttpClient } from "@/shared/api/http-client";
import { OrgQualificationsPanel } from "../components/org-qualifications-panel";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("OrgQualificationsPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("loads reusable credential cards with multi-category reuse badge, signed preview, expiry input, and deletes last file", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        const url = String(config.url ?? "");
        const method = String(config.method ?? "GET").toUpperCase();
        if (url === "/providers/current/eligibility" && method === "GET") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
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
                      requirementId: "req-1",
                      credentialTypeId: "ctype-1",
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
                  categoryId: "cat-5",
                  categoryCode: "SOLAR_PANEL_CARE",
                  categoryName: "Bảo trì điện mặt trời",
                  riskLevel: "MEDIUM",
                  active: true,
                  requiresQualification: true,
                  eligible: false,
                  requirements: [
                    {
                      requirementId: "req-2",
                      credentialTypeId: "ctype-1",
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
              ],
            },
          };
        }
        if (url === "/providers/current/credentials" && method === "GET") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                {
                  id: "cred-1",
                  ownerType: "ORGANIZATION",
                  ownerId: "p-1",
                  credentialTypeId: "ctype-1",
                  credentialTypeCode: "REFRIGERATION_LICENSE",
                  credentialTypeName: "Chứng chỉ hành nghề điện lạnh",
                  expiresAt: "2027-12-31T23:59:59Z",
                  status: "PENDING",
                  effectiveStatus: "PENDING",
                  requiredByCategoryCodes: ["AC_REPAIR_INSTALL", "SOLAR_PANEL_CARE"],
                  documents: [
                    {
                      id: "doc-1",
                      objectKey: "organizations/user-1/cert-1.png",
                      bucket: "organization-evidence",
                      fileName: "chung-chi-dien-lanh.png",
                      contentType: "image/png",
                    },
                  ],
                  createdAt: "2026-12-03T00:00:00Z",
                  updatedAt: "2026-12-03T00:00:00Z",
                  deletable: true,
                },
              ],
            },
          };
        }
        if (url === "/providers/current/credentials/cred-1" && method === "DELETE") {
          return { status: 204, data: null };
        }
        if (url.startsWith("/organizations/org-1/evidence") && method === "DELETE") {
          return { status: 204, data: null };
        }
        return { status: 200, data: { success: true, data: null } };
      });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/evidence/signed-url")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { signedUrl: "https://cdn.example.com/signed-cert-1.png" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true, data: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithQuery(<OrgQualificationsPanel organizationId="org-1" />);

    expect(
      await screen.findByText("chung-chi-dien-lanh.png")
    ).toBeInTheDocument();
    expect(screen.getByText("Áp dụng 2 danh mục")).toBeInTheDocument();
    expect(screen.getByText("Bảo trì điện mặt trời")).toBeInTheDocument();
    expect(
      (screen.getByLabelText(/Ngày hết hạn/i) as HTMLInputElement).value
    ).toBe("2027-12-31");

    await waitFor(() => {
      const img = screen.getByAltText("chung-chi-dien-lanh.png") as HTMLImageElement;
      expect(img.src).toContain("https://cdn.example.com/signed-cert-1.png");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Xóa tệp chung-chi-dien-lanh.png" })
    );

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "/providers/current/credentials/cred-1",
          method: "DELETE",
        })
      );
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          url: expect.stringContaining("/organizations/org-1/evidence?objectKey="),
          method: "DELETE",
        })
      );
    });
  });

  it("preserves audited VERIFIED credentials instead of hard-deleting when staging a replacement", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        const url = String(config.url ?? "");
        const method = String(config.method ?? "GET").toUpperCase();
        if (url === "/providers/current/eligibility" && method === "GET") {
          return {
            status: 200,
            data: { success: true, data: [] },
          };
        }
        if (url === "/providers/current/credentials" && method === "GET") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                {
                  id: "cred-verified",
                  ownerType: "ORGANIZATION",
                  ownerId: "p-1",
                  credentialTypeId: "ctype-1",
                  credentialTypeCode: "ELECTRICAL_SAFETY_CERT",
                  credentialTypeName: "Chứng chỉ an toàn điện",
                  expiresAt: "2027-12-31T23:59:59Z",
                  status: "VERIFIED",
                  effectiveStatus: "VERIFIED",
                  requiredByCategoryCodes: ["ELECTRICAL_REPAIR"],
                  documents: [
                    {
                      id: "doc-v1",
                      mediaId: "media-v1",
                      objectKey: "orgs/1/verified.pdf",
                      bucket: "private-docs",
                      fileName: "verified-cert.pdf",
                      contentType: "application/pdf",
                    },
                  ],
                  createdAt: "2026-12-03T00:00:00Z",
                  updatedAt: "2026-12-03T00:00:00Z",
                  deletable: false,
                },
              ],
            },
          };
        }
        return { status: 200, data: { success: true, data: null } };
      });

    renderWithQuery(<OrgQualificationsPanel organizationId="org-1" />);

    expect(await screen.findByText("verified-cert.pdf")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Xóa tệp verified-cert.pdf" })
    );

    await waitFor(() => {
      expect(screen.queryByText("verified-cert.pdf")).not.toBeInTheDocument();
    });
    expect(requestSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("shows upcoming renewal warning and loads credential history on expand", async () => {
    const expiringSoonIso = new Date(Date.now() + 5 * 86_400_000).toISOString();
    vi.spyOn(browserHttpClient, "request").mockImplementation(async (config) => {
      const url = String(config.url ?? "");
      const method = String(config.method ?? "GET").toUpperCase();
      if (url === "/providers/current/eligibility" && method === "GET") {
        return { status: 200, data: { success: true, data: [] } };
      }
      if (url === "/providers/current/credentials" && method === "GET") {
        return {
          status: 200,
          data: {
            success: true,
            data: [
              {
                id: "cred-soon",
                ownerType: "ORGANIZATION",
                ownerId: "p-1",
                credentialTypeId: "ctype-1",
                credentialTypeCode: "ELECTRICAL_SAFETY_CERT",
                credentialTypeName: "Chứng chỉ an toàn điện",
                expiresAt: expiringSoonIso,
                status: "VERIFIED",
                effectiveStatus: "VERIFIED",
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
              },
            ],
          },
        };
      }
      if (url === "/providers/current/credentials/cred-soon/history" && method === "GET") {
        return {
          status: 200,
          data: {
            success: true,
            data: [
              {
                id: "hist-1",
                credentialId: "cred-soon",
                eventType: "VERIFIED",
                status: "VERIFIED",
                reason: "Hồ sơ hợp lệ",
                documents: [{ id: "doc-1", fileName: "elec.pdf" }],
                occurredAt: "2026-12-03T12:00:00Z",
              },
            ],
          },
        };
      }
      return { status: 200, data: { success: true, data: null } };
    });

    renderWithQuery(<OrgQualificationsPanel organizationId="org-1" />);

    expect(await screen.findByText(/Chứng chỉ sẽ hết hạn vào/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lịch sử xét duyệt/ }));
    expect(await screen.findByText("Hồ sơ hợp lệ")).toBeInTheDocument();
    expect(screen.getByText(/Tệp \(1\): elec\.pdf/)).toBeInTheDocument();
  });

  it("stages draft removal locally instead of calling DELETE when a resubmitted PENDING credential has prior review history (deletable=false)", async () => {
    const requestSpy = vi
      .spyOn(browserHttpClient, "request")
      .mockImplementation(async (config) => {
        const url = String(config.url ?? "");
        const method = String(config.method ?? "GET").toUpperCase();
        if (url === "/providers/current/eligibility" && method === "GET") {
          return { status: 200, data: { success: true, data: [] } };
        }
        if (url === "/providers/current/credentials" && method === "GET") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                {
                  id: "cred-resubmitted",
                  ownerType: "ORGANIZATION",
                  ownerId: "p-1",
                  credentialTypeId: "ctype-1",
                  credentialTypeCode: "ELECTRICAL_SAFETY_CERT",
                  credentialTypeName: "Chứng chỉ an toàn điện",
                  expiresAt: "2027-12-31T23:59:59Z",
                  status: "PENDING",
                  effectiveStatus: "PENDING",
                  verifiedAt: null,
                  deletable: false,
                  requiredByCategoryCodes: ["ELECTRICAL_REPAIR"],
                  documents: [
                    {
                      id: "doc-r1",
                      mediaId: "media-r1",
                      objectKey: "orgs/1/renewed.pdf",
                      bucket: "private-docs",
                      fileName: "renewed-pending.pdf",
                      contentType: "application/pdf",
                    },
                  ],
                  createdAt: "2026-12-01T00:00:00Z",
                  updatedAt: "2026-12-03T12:00:00Z",
                },
              ],
            },
          };
        }
        return { status: 200, data: { success: true, data: null } };
      });

    renderWithQuery(<OrgQualificationsPanel organizationId="org-1" />);

    expect(await screen.findByText("renewed-pending.pdf")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Xóa tệp renewed-pending.pdf" })
    );

    await waitFor(() => {
      expect(screen.queryByText("renewed-pending.pdf")).not.toBeInTheDocument();
    });
    expect(requestSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "DELETE" })
    );
  });
});
