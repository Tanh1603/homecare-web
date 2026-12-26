import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/shared/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      exchangeCodeForSession: mocks.exchangeCodeForSession,
      verifyOtp: mocks.verifyOtp,
      getSession: mocks.getSession,
      getUser: mocks.getUser,
    },
  })),
}));

describe("GET /auth/callback role-aware redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    mocks.verifyOtp.mockResolvedValue({ error: null });
  });

  it.each([
    [["CUSTOMER"], "http://localhost:3000/"],
    [["TECHNICIAN"], "http://localhost:3000/technician"],
    [["ADMIN"], "http://localhost:3000/admin"],
    [["ORGANIZATION"], "http://localhost:3000/org"],
  ])("redirects %j to %s when next is omitted", async (roles, expected) => {
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: "" } } });
    mocks.getUser.mockResolvedValue({ data: { user: { app_metadata: { roles } } } });

    const res = await GET(new Request("http://localhost:3000/auth/callback?code=oauth-123"));

    expect(res.headers.get("location")).toBe(expected);
  });

  it("rejects external next URLs and falls back to role home", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: "" } } });
    mocks.getUser.mockResolvedValue({ data: { user: { app_metadata: { roles: ["CUSTOMER"] } } } });

    const res = await GET(
      new Request("http://localhost:3000/auth/callback?code=oauth-123&next=https://evil.example")
    );

    expect(res.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("redirects recovery otp to /reset-password", async () => {
    const res = await GET(
      new Request("http://localhost:3000/auth/callback?token_hash=abc&type=recovery")
    );

    expect(res.headers.get("location")).toBe("http://localhost:3000/reset-password");
  });
});
