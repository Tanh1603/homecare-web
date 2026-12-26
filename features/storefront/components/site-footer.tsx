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
          <Link href="/technician" className="hover:text-primary">
            Cổng kỹ thuật viên
          </Link>
          <Link href="/org" className="hover:text-primary">
            Cổng đối tác
          </Link>
          <Link href="/login?mode=signup&next=/register/org" className="hover:text-primary">
            Đăng ký đối tác
          </Link>
          <Link href="/services" className="hover:text-primary">
            Chính sách dịch vụ
          </Link>
          <Link href="/account" className="hover:text-primary">
            Liên hệ hỗ trợ
          </Link>
        </div>
      </div>
    </footer>
  );
}
