import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-surface pb-16 md:pb-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold text-foreground">HomeCare</p>
          <p className="mt-1 text-xs">
            Nền tảng dịch vụ sửa chữa, bảo trì và mua sắm thiết bị gia đình.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <Link href="/services" className="hover:text-primary-text">
            Dịch vụ gia đình
          </Link>
          <Link href="/products" className="hover:text-primary-text">
            Thiết bị & linh kiện
          </Link>
          <Link href="/ai" className="hover:text-primary-text">
            AI Tư vấn hỗ trợ
          </Link>
          <Link href="/technician" className="hover:text-primary-text">
            Cổng kỹ thuật viên
          </Link>
          <Link href="/org" className="hover:text-primary-text">
            Cổng đối tác
          </Link>
          <Link href="/login?mode=signup&next=/register/org" className="hover:text-primary-text">
            Đăng ký đối tác
          </Link>
        </div>
      </div>
    </footer>
  );
}
