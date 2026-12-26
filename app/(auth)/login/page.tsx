"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, Eye, EyeOff, LoaderCircle, MailCheck, RefreshCw } from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { getSafeAuthNext, ORGANIZATION_SIGNUP_URL, resolveAuthRedirect } from "@/shared/auth/redirect";
import { extractRolesFromJwt } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/shared/ui/input-otp";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Skeleton } from "@/shared/ui/skeleton";

const emailSchema = z.string().trim().email("Email không hợp lệ");
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
});

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Họ và tên tối thiểu 2 ký tự"),
    email: emailSchema,
    password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
    confirmPassword: z.string().min(6, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận không khớp",
  });

type LoginForm = z.infer<typeof loginSchema>;
type SignUpForm = z.infer<typeof signUpSchema>;

type AuthMode = "login" | "signup" | "verify";
const PENDING_SIGNUP_KEY = "hc_pending_signup";
const pendingVerificationSchema = z.object({ email: emailSchema, next: z.string().nullable() });
type PendingVerification = z.infer<typeof pendingVerificationSchema>;

function readPendingVerification(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_SIGNUP_KEY);
  } catch {
    return null;
  }
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function parsePendingVerification(saved: string | null): PendingVerification | null {
  if (!saved) return null;
  try {
    const result = pendingVerificationSchema.safeParse(JSON.parse(saved));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function LoginFormCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = getSafeAuthNext(searchParams.get("next"));
  const requestedMode = searchParams.get("mode");
  const recoveryMode = requestedMode === "verify";
  const mode = requestedMode === "signup" || recoveryMode ? "signup" : "login";

  const [submitting, setSubmitting] = React.useState(false);
  const [oauthPending, setOauthPending] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);

  const savedVerification = React.useSyncExternalStore(subscribeToStorage, readPendingVerification, () => null);
  const [verification, setVerification] = React.useState<PendingVerification | null>();
  const pendingVerification = verification === undefined ? parsePendingVerification(savedVerification) : verification;
  const pendingOtpEmail = pendingVerification?.email;
  const verificationNext = nextParam ?? getSafeAuthNext(pendingVerification?.next ?? null);
  const showingVerification = mode === "signup" && (Boolean(pendingOtpEmail) || recoveryMode);
  const [otpCode, setOtpCode] = React.useState("");
  const [verifyingOtp, setVerifyingOtp] = React.useState(false);
  const [resendingOtp, setResendingOtp] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  function changeMode(nextMode: AuthMode, next = nextParam) {
    setAuthError(null);
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("next", next);
    else params.delete("next");
    if (nextMode === "login") {
      params.delete("mode");
    } else {
      params.set("mode", nextMode);
    }
    const qs = params.toString();
    router.replace(qs ? `/login?${qs}` : "/login", { scroll: false });
  }

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signUpForm = useForm<SignUpForm>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  function updateVerification(pending: PendingVerification | null) {
    setVerification(pending);
    setOtpCode("");
    try {
      if (pending) window.sessionStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(pending));
      else window.sessionStorage.removeItem(PENDING_SIGNUP_KEY);
    } catch {
      // The current attempt works in memory when browser storage is unavailable.
    }
  }

  function finishAuthentication(accessToken: string, appRoles: unknown, next: string | null) {
    const roles = extractRolesFromJwt(accessToken);
    if (Array.isArray(appRoles)) roles.push(...appRoles);
    updateVerification(null);
    setRedirecting(true);
    // A fresh request uses the session cookie written by the auth SDK.
    window.location.replace(resolveAuthRedirect(next, roles));
  }

  function onRecoveryEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emailSchema.safeParse(new FormData(event.currentTarget).get("email"));
    if (!email.success) {
      setAuthError("Email không hợp lệ");
      return;
    }
    setAuthError(null);
    setResendCooldown(0);
    updateVerification({ email: email.data, next: verificationNext });
  }

  async function handleGoogleLogin() {
    setOauthPending(true);
    setAuthError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextParam) {
        callbackUrl.searchParams.set("next", nextParam);
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });
      if (error) {
        setAuthError(error.message);
        toast.error(error.message);
        setOauthPending(false);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo đăng nhập Google";
      setAuthError(msg);
      toast.error(msg);
      setOauthPending(false);
    }
  }

  async function onLoginSubmit(values: LoginForm) {
    setSubmitting(true);
    setAuthError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });
      if (error) {
        if (error.code === "email_not_confirmed") {
          updateVerification({ email: values.email, next: verificationNext });
          loginForm.reset({ email: values.email, password: "" });
          setResendCooldown(0);
          changeMode("verify", verificationNext);
          toast.error("Email chưa được xác thực. Vui lòng nhập mã xác thực.");
          return;
        }
        setAuthError(error.message);
        toast.error(error.message);
        return;
      }
      if (!data.session) throw new Error("Không thể bắt đầu phiên đăng nhập.");
      toast.success("Đăng nhập thành công");
      finishAuthentication(data.session.access_token, data.user?.app_metadata?.roles, nextParam);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể kết nối dịch vụ xác thực";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function onSignUpSubmit(values: SignUpForm) {
    setSubmitting(true);
    setAuthError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName,
          },
        },
      });
      if (error) {
        setAuthError(error.message);
        toast.error(error.message);
        return;
      }

      if (data.session) {
        toast.success("Tạo tài khoản và đăng nhập thành công!");
        finishAuthentication(data.session.access_token, data.user?.app_metadata?.roles, nextParam);
        return;
      }

      updateVerification({ email: values.email, next: nextParam });
      signUpForm.reset();
      setResendCooldown(60);
      toast.success("Đã gửi mã xác thực đến email của bạn.");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể tạo tài khoản mới lúc này";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function onVerifyOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingOtpEmail) return;
    const cleaned = otpCode.replace(/\s+/g, "");
    if (cleaned.length < 6) {
      setAuthError("Vui lòng nhập đầy đủ mã xác thực từ email.");
      return;
    }

    setVerifyingOtp(true);
    setAuthError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: pendingOtpEmail,
        token: cleaned,
        type: "signup",
      });
      if (error) {
        setAuthError(error.message);
        toast.error(error.message);
        return;
      }

      if (data.session) {
        toast.success("Xác thực email thành công!");
        finishAuthentication(data.session.access_token, data.user?.app_metadata?.roles, verificationNext);
        return;
      }

      loginForm.setValue("email", pendingOtpEmail);
      updateVerification(null);
      changeMode("login", verificationNext);
      toast.success("Xác thực email thành công! Vui lòng đăng nhập.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể xác thực mã OTP.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleResendOtp() {
    if (!pendingOtpEmail || resendCooldown > 0) return;
    setResendingOtp(true);
    setAuthError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: pendingOtpEmail,
      });
      if (error) {
        setAuthError(error.message);
        toast.error(error.message);
        return;
      }
      setResendCooldown(60);
      toast.success(`Đã gửi lại mã xác thực tới ${pendingOtpEmail}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể gửi lại mã xác thực."
      );
    } finally {
      setResendingOtp(false);
    }
  }

  if (redirecting) {
    return (
      <Card className="w-full max-w-md shadow-sm">
        <CardContent className="flex items-center justify-center gap-2 py-8" role="status">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Đang chuyển trang…
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <Link
          href="/"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl overflow-hidden shadow-xs"
        >
          <Image
            src="/homecare-logo.svg"
            alt="HomeCare Logo"
            width={48}
            height={48}
            className="h-12 w-12 object-contain"
            priority
          />
        </Link>
        <h1 className="text-xl font-semibold leading-none tracking-tight">
          {showingVerification
            ? "Xác thực địa chỉ email"
            : mode === "login"
              ? "Đăng nhập HomeCare Portal"
              : "Tạo tài khoản HomeCare"}
        </h1>
        <CardDescription>
          {showingVerification
            ? "Xác thực email để hoàn tất đăng ký tài khoản HomeCare."
            : mode === "login"
              ? "Đăng nhập cho Khách hàng, Kỹ thuật viên, Đối tác và Quản trị."
              : "Tạo tài khoản HomeCare mới để đặt dịch vụ, mua sắm hoặc đăng ký đối tác."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {authError ? (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle />
            <AlertDescription className="text-xs">{authError}</AlertDescription>
          </Alert>
        ) : null}

        <Tabs
          value={mode}
          onValueChange={(value) => {
            if (value === "login" || value === "signup") {
              changeMode(value);
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="login">Đăng nhập</TabsTrigger>
            <TabsTrigger value="signup">Tạo tài khoản</TabsTrigger>
          </TabsList>

          <TabsContent value="login">
            <form
              onSubmit={loginForm.handleSubmit(onLoginSubmit)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="ops@bachkhoapro.vn"
                  {...loginForm.register("email")}
                />
                {loginForm.formState.errors.email ? (
                  <p className="text-xs text-destructive">
                    {loginForm.formState.errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Mật khẩu</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pr-10"
                    {...loginForm.register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {loginForm.formState.errors.password ? (
                  <p className="text-xs text-destructive">
                    {loginForm.formState.errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={submitting || oauthPending}>
                {submitting ? "Đang xác thực..." : "Đăng nhập"}
              </Button>

              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-xs text-muted-foreground">hoặc</span>
                <Separator className="flex-1" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={submitting || oauthPending}
                onClick={handleGoogleLogin}
              >
                {oauthPending ? (
                  <LoaderCircle className="animate-spin" data-icon="inline-start" aria-hidden="true" />
                ) : null}
                Tiếp tục với Google
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="signup">
            {pendingOtpEmail ? (
              <form onSubmit={onVerifyOtpSubmit} className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-secondary p-3 text-xs text-muted-foreground">
                  <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <p>
                    Vui lòng kiểm tra hộp thư{" "}
                    <strong className="text-foreground">
                      {pendingOtpEmail}
                    </strong>{" "}
                    và nhập mã xác thực gồm 6–8 chữ số.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-otp">Mã xác thực email (OTP)</Label>
                  <div className="flex justify-center">
                    <InputOTP
                      id="signup-otp"
                      maxLength={8}
                      pattern={REGEXP_ONLY_DIGITS}
                      value={otpCode}
                      onChange={setOtpCode}
                      autoComplete="one-time-code"
                      autoFocus
                    >
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                      </InputOTPGroup>
                      <InputOTPSeparator />
                      <InputOTPGroup>
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                        <InputOTPSlot index={6} />
                        <InputOTPSlot index={7} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={verifyingOtp || otpCode.trim().length < 6}
                >
                  {verifyingOtp ? "Đang xác thực..." : "Xác nhận mã OTP"}
                </Button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={verifyingOtp || resendingOtp}
                    onClick={() => {
                      updateVerification(null);
                      changeMode(recoveryMode ? "verify" : "signup", verificationNext);
                    }}
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Đổi email khác
                  </button>
                  <button
                    type="button"
                    disabled={resendingOtp || resendCooldown > 0}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {resendCooldown > 0
                      ? `Gửi lại (${resendCooldown}s)`
                      : "Gửi lại mã"}
                  </button>
                </div>
              </form>
            ) : recoveryMode ? (
              <form onSubmit={onRecoveryEmailSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="verification-email">Email</Label>
                  <Input id="verification-email" name="email" type="email" autoComplete="email" required />
                  <p className="text-xs text-muted-foreground">Nhập địa chỉ email đã dùng để đăng ký.</p>
                </div>
                <Button type="submit" className="w-full">Tiếp tục xác thực</Button>
                <Button type="button" variant="link" className="px-0" onClick={() => changeMode("signup")}>
                  Quay lại tạo tài khoản
                </Button>
              </form>
            ) : (
              <form
                onSubmit={signUpForm.handleSubmit(onSignUpSubmit)}
                className="space-y-3.5"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="signup-fullname">Họ và tên</Label>
                  <Input
                    id="signup-fullname"
                    autoComplete="name"
                    placeholder="Nguyễn Văn A"
                    {...signUpForm.register("fullName")}
                  />
                  {signUpForm.formState.errors.fullName ? (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="chu-so-huu@doanhnghiep.vn"
                    {...signUpForm.register("email")}
                  />
                  {signUpForm.formState.errors.email ? (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password">Mật khẩu</Label>
                  <Input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Tối thiểu 6 ký tự"
                    {...signUpForm.register("password")}
                  />
                  {signUpForm.formState.errors.password ? (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm">Xác nhận mật khẩu</Label>
                  <Input
                    id="signup-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu"
                    {...signUpForm.register("confirmPassword")}
                  />
                  {signUpForm.formState.errors.confirmPassword ? (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.confirmPassword.message}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Đang tạo tài khoản..." : "Tạo tài khoản"}
                </Button>
              </form>
            )}
          </TabsContent>
        </Tabs>

        {!showingVerification ? (
          <Button
            type="button"
            variant="link"
            className="mt-2 px-0 text-xs"
            disabled={submitting}
            onClick={() => changeMode("verify", verificationNext)}
          >
            Xác thực email đăng ký
          </Button>
        ) : null}

        <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
          <Link
            href={ORGANIZATION_SIGNUP_URL}
            className="font-medium text-primary dark:text-accent-foreground hover:underline"
          >
            Đăng ký đối tác HomeCare
          </Link>
          <Link href="/" className="hover:underline">
            Về trang chủ
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <React.Suspense
        fallback={
          <Card className="w-full max-w-md shadow-sm" aria-busy="true">
            <CardHeader className="items-center space-y-3">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <Skeleton className="h-6 w-56 max-w-full" />
              <Skeleton className="h-4 w-full max-w-72" />
            </CardHeader>
            <CardContent
              className="space-y-5"
              role="status"
              aria-label="Đang tải biểu mẫu đăng nhập"
            >
              <Skeleton className="h-10 w-full" />
              <div className="space-y-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <Skeleton className="h-10 w-full" />
              </div>
            </CardContent>
          </Card>
        }
      >
        <LoginFormCard />
      </React.Suspense>
    </main>
  );
}
