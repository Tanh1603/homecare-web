import Link from "next/link";
import { ShieldAlert, Smartphone } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader } from "@/shared/ui/card";

export default async function UnauthorizedPage({
  searchParams,
}: {
  searchParams?: Promise<{ reason?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const isMobileOnly = resolvedParams?.reason === "mobile_only";

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            {isMobileOnly ? (
              <Smartphone className="h-6 w-6" />
            ) : (
              <ShieldAlert className="h-6 w-6" />
            )}
          </div>
          <h1 className="text-base font-semibold leading-none tracking-tight">
            {isMobileOnly
              ? "Tài khoản dùng trên ứng dụng HomeCare"
              : "Không có quyền truy cập"}
          </h1>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {isMobileOnly
              ? "Cổng Web chỉ dành cho Tổ chức đối tác và Quản trị viên hệ thống. Nếu bạn là Khách hàng hoặc Kỹ thuật viên, vui lòng sử dụng ứng dụng di động HomeCare."
              : "Tài khoản của bạn chưa được cấp quyền truy cập phân hệ này. Vui lòng liên hệ quản trị viên hoặc đăng nhập bằng tài khoản phù hợp."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline">
              <Link href="/">Về trang chủ</Link>
            </Button>
            {isMobileOnly ? (
              <Button asChild variant="outline">
                <Link href="/register/org">Đăng ký đối tác</Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href="/login">Đăng nhập tài khoản khác</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
