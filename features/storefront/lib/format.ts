export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "Liên hệ";
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;
}
