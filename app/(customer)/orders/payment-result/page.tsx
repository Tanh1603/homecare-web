import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { requireCustomer } from "@/shared/auth/guards";
import { SiteHeader } from "@/features/storefront/components/site-header";
import { SiteFooter } from "@/features/storefront/components/site-footer";
import { CustomerOrderDetailView } from "@/features/storefront/components/customer-order-detail-view";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";

export const dynamic = "force-dynamic";

export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<{
    orderId?: string;
    vnp_TxnRef?: string;
    vnp_ResponseCode?: string;
  }>;
}) {
  const query = await searchParams;
  const auth = await requireCustomer("/orders/payment-result");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader authenticated email={auth.email} roles={auth.roles} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Kết quả thanh toán</h1>
          <Link href="/orders" className="text-sm font-medium text-primary hover:underline">
            ← Tất cả đơn hàng
          </Link>
        </div>

        {query.orderId ? (
          <CustomerOrderDetailView orderId={query.orderId} paymentReturnNotice />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Đang đối soát giao dịch VNPay</CardTitle>
              <CardDescription>
                {query.vnp_TxnRef
                  ? `Mã giao dịch tham chiếu: ${query.vnp_TxnRef}`
                  : "Hệ thống đang kiểm tra trạng thái thanh toán từ máy chủ HomeCare."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Alert>
                <AlertCircle />
                <AlertTitle>Xác minh trực tiếp từ máy chủ</AlertTitle>
                <AlertDescription>
                  Trạng thái thanh toán chỉ được công nhận sau khi HomeCare nhận và xác thực IPN từ VNPay.
                  Vui lòng mở danh sách đơn hàng để kiểm tra trạng thái mới nhất.
                </AlertDescription>
              </Alert>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/orders">Xem đơn hàng của tôi</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Về trang chủ</Link>
              </Button>
            </CardFooter>
          </Card>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
