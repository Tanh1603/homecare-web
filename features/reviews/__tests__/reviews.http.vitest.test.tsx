import { beforeEach, describe, expect, it, vi } from "vitest";
import { reviewsHttpApi } from "../api/reviews.http";
import { requestGateway } from "@/shared/api/http-client";
import { shouldAttachOrganizationHeader } from "@/shared/api/org-header-policy";

vi.mock("@/shared/api/http-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/api/http-client")>();
  return {
    ...actual,
    requestGateway: vi.fn(),
  };
});

describe("reviewsHttpApi.orgListProductsForFilter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requestGateway).mockResolvedValue({
      items: [{ id: "prod-1", name: "Remote máy lạnh" }],
    });
  });

  it("sends explicit organization scope, organizationId, and merchantId for inactive products", async () => {
    const result = await reviewsHttpApi.orgListProductsForFilter("org-123");

    expect(result).toEqual([{ id: "prod-1", name: "Remote máy lạnh" }]);
    expect(requestGateway).toHaveBeenCalledWith({
      method: "GET",
      url: "/products",
      params: {
        merchantId: "org-123",
        includeInactive: "true",
        page: "1",
        size: "100",
      },
      headers: {
        "x-homecare-scope": "organization",
        "X-Organization-Id": "org-123",
      },
    });
    expect(
      shouldAttachOrganizationHeader(
        "GET",
        "/products?merchantId=org-123&includeInactive=true&page=1&size=100",
        "organization"
      )
    ).toBe(true);
  });
});
