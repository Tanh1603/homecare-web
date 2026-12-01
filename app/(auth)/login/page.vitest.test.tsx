import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LoginPage from "./page";

const mocks = vi.hoisted(() => ({
  search: "",
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock("@/shared/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: mocks }),
}));

const accountEmail = "owner@example.com";

async function submitLogin() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: accountEmail } });
  fireEvent.change(screen.getByLabelText("Mật khẩu"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
  await waitFor(() => expect(mocks.signInWithPassword).toHaveBeenCalledOnce());
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  mocks.search = "";
});
Object.defineProperty(document, "elementFromPoint", { value: () => null });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("resumes an unfinished signup after remount and retains the organization destination", async () => {
  mocks.search = "mode=signup&next=/register/org";
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
  const page = render(<LoginPage />);

  fireEvent.change(screen.getByLabelText("Họ và tên"), { target: { value: "Test Owner" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: accountEmail } });
  fireEvent.change(screen.getByLabelText("Mật khẩu", { exact: true }), { target: { value: "test-password" } });
  fireEvent.change(screen.getByLabelText("Xác nhận mật khẩu"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
  await screen.findByLabelText(/Mã xác thực email/);
  expect(Object.values(sessionStorage).join()).not.toContain("test-password");
  page.unmount();

  mocks.search = "mode=signup";
  render(<LoginPage />);
  const otp = await screen.findByLabelText(/Mã xác thực email/);
  expect(otp).toHaveValue("");
  fireEvent.change(otp, { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận mã OTP" }));

  await waitFor(() => expect(mocks.verifyOtp).toHaveBeenCalledWith({
    email: accountEmail,
    token: "123456",
    type: "signup",
  }));
  expect(mocks.replace).toHaveBeenCalledWith("/login?next=%2Fregister%2Forg", { scroll: false });
  expect(sessionStorage.length).toBe(0);
});

it("allows an email and existing OTP to be entered when no verification state was saved", async () => {
  const page = render(<LoginPage />);
  fireEvent.click(screen.getByRole("button", { name: "Xác thực email đăng ký" }));
  expect(mocks.replace).toHaveBeenCalledWith("/login?mode=verify", { scroll: false });
  mocks.search = "mode=verify";
  page.rerender(<LoginPage />);

  fireEvent.change(screen.getByLabelText("Email"), { target: { value: accountEmail } });
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục xác thực" }));

  expect(await screen.findByLabelText(/Mã xác thực email/)).toBeInTheDocument();
  expect(mocks.signUp).not.toHaveBeenCalled();
  mocks.resend.mockResolvedValue({ error: null });
  fireEvent.click(screen.getByRole("button", { name: "Gửi lại mã" }));
  await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith({ type: "signup", email: accountEmail }));
});

it("offers verification when login reports an unconfirmed email", async () => {
  mocks.search = "next=/register/org";
  mocks.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { code: "email_not_confirmed" } });
  const page = render(<LoginPage />);
  await submitLogin();
  expect(mocks.replace).toHaveBeenCalledWith("/login?next=%2Fregister%2Forg&mode=verify", { scroll: false });
  mocks.search = "next=/register/org&mode=verify";
  page.rerender(<LoginPage />);

  expect(await screen.findByLabelText(/Mã xác thực email/)).toBeInTheDocument();
  expect(screen.getAllByText(accountEmail, { exact: false }).length).toBeGreaterThan(0);
});

it("keeps authenticated users in a loading state while leaving login", async () => {
  const leave = vi.fn();
  vi.stubGlobal("location", { ...location, replace: leave });
  mocks.search = "next=/register/org";
  mocks.signInWithPassword.mockResolvedValue({ data: { session: { access_token: "test-token" } }, error: null });
  render(<LoginPage />);
  await submitLogin();

  expect(await screen.findByRole("status")).toHaveTextContent("Đang chuyển trang");
  expect(leave).toHaveBeenCalledExactlyOnceWith("/register/org");
  expect(mocks.push).not.toHaveBeenCalled();
  expect(mocks.refresh).not.toHaveBeenCalled();
});
