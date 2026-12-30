import { Badge, type BadgeProps } from "./badge";

const STATUS_CONFIG: Record<
  string,
  { label: string; variant: BadgeProps["variant"] }
> = {
  APPROVED: { label: "Đã duyệt", variant: "success" },
  ACTIVE: { label: "Hoạt động", variant: "success" },
  COMPLETED: { label: "Hoàn thành", variant: "success" },
  DELIVERED: { label: "Đã giao", variant: "success" },
  CONFIRMED: { label: "Đã xác nhận", variant: "success" },
  PAID: { label: "Đã thanh toán", variant: "success" },
  PENDING: { label: "Chờ duyệt", variant: "warning" },
  AWAITING_PAYMENT: { label: "Chờ thanh toán", variant: "warning" },
  UNPAID: { label: "Chưa thanh toán", variant: "warning" },
  IN_PROGRESS: { label: "Đang xử lý", variant: "default" },
  ASSIGNED: { label: "Đã điều phối", variant: "default" },
  UNASSIGNED: { label: "Chưa phân công", variant: "secondary" },
  ALLOCATED: { label: "Đã phân bổ", variant: "default" },
  OFFERED: { label: "Chờ nhận ca", variant: "warning" },
  COMMITTED: { label: "Đã nhận ca", variant: "success" },
  AVAILABLE: { label: "Sẵn sàng", variant: "success" },
  BOOKED: { label: "Đã đặt lịch", variant: "default" },
  BLOCKED: { label: "Đã khóa", variant: "secondary" },
  BUSY: { label: "Đang bận", variant: "warning" },
  OFFLINE: { label: "Ngoại tuyến", variant: "secondary" },
  INACTIVE: { label: "Ngừng hoạt động", variant: "secondary" },
  REJECTED: { label: "Từ chối", variant: "destructive" },
  SUSPENDED: { label: "Tạm ngưng", variant: "destructive" },
  BANNED: { label: "Cấm vĩnh viễn", variant: "destructive" },
  CANCELLED: { label: "Đã hủy", variant: "secondary" },
  EXPIRED: { label: "Hết hạn", variant: "secondary" },
  APPROVED_PENDING_MANUAL_REFUND: {
    label: "Chờ hoàn tiền thủ công",
    variant: "warning",
  },
  REFUND_SUBMITTED: { label: "Đang xử lý hoàn tiền", variant: "default" },
  REFUNDED: { label: "Đã hoàn tiền", variant: "success" },
  REFUND_FAILED: { label: "Hoàn tiền thất bại", variant: "destructive" },
  MANUAL_REVIEW: { label: "Cần kiểm tra thủ công", variant: "warning" },
  WAITING_FOR_PARTS: { label: "Chờ linh kiện", variant: "warning" },
  CUSTOMER_NO_SHOW: { label: "Khách vắng mặt", variant: "secondary" },
  COMPLETED_PENDING_ACCEPTANCE: { label: "Chờ nghiệm thu", variant: "warning" },
  ACCEPTED: { label: "Đã nghiệm thu", variant: "success" },
  REVISION_REQUESTED: { label: "Yêu cầu sửa lại", variant: "warning" },
  DISPUTED: { label: "Đang tranh chấp", variant: "destructive" },
  CLOSED_UNRESOLVED: { label: "Đóng chưa giải quyết", variant: "secondary" },
  SUBMITTED: { label: "Mới gửi", variant: "warning" },
  UNDER_REVIEW: { label: "Đang xem xét", variant: "default" },
  AWAITING_PROVIDER_RESPONSE: { label: "Chờ đối tác phản hồi", variant: "warning" },
  AWAITING_CUSTOMER_EVIDENCE: { label: "Chờ khách bổ sung", variant: "warning" },
  RESOLUTION_PROPOSED: { label: "Đã đề xuất xử lý", variant: "default" },
  RESOLVED: { label: "Đã giải quyết", variant: "success" },
  ESCALATED: { label: "Chuyển ngoài nền tảng", variant: "destructive" },
  CLOSED: { label: "Đã đóng", variant: "secondary" },
  PUBLISHED: { label: "Đang hiển thị", variant: "success" },
  DRAFT: { label: "Bản nháp", variant: "secondary" },
  ARCHIVED: { label: "Đã lưu trữ", variant: "secondary" },
  HIDDEN: { label: "Đã ẩn (Kiểm duyệt)", variant: "warning" },
  DELETED: { label: "Đã xóa vĩnh viễn", variant: "secondary" },
  NOTIFICATION_FAILED: { label: "Lỗi gửi thông báo", variant: "destructive" },
  ARRIVED: { label: "Đã đến nơi", variant: "default" },
  DIAGNOSED: { label: "Đã chẩn đoán", variant: "default" },
  STARTED: { label: "Đã bắt đầu thi công", variant: "default" },
  NOTE: { label: "Ghi chú thi công", variant: "secondary" },
  CREATED: { label: "Mới tạo", variant: "secondary" },
  PROCESSING: { label: "Đang xử lý", variant: "default" },
  PACKED: { label: "Đã đóng gói", variant: "default" },
  SHIPPED: { label: "Đang giao hàng", variant: "default" },
  PARTIALLY_SHIPPED: { label: "Giao một phần", variant: "warning" },
  READY_FOR_PICKUP: { label: "Sẵn sàng lấy hàng", variant: "default" },
  SUCCEEDED: { label: "Thành công", variant: "success" },
  FAILED: { label: "Thất bại", variant: "destructive" },
  AUTHORIZED: { label: "Đã ủy quyền", variant: "default" },
  DECLINED: { label: "Đã từ chối", variant: "secondary" },
  NEW: { label: "Mới", variant: "default" },
  OPEN: { label: "Đang mở", variant: "warning" },
};

const DOMAIN_STATUS_CONFIG: Record<
  "booking" | "return",
  Record<string, { label: string; variant: BadgeProps["variant"] }>
> = {
  booking: {
    REQUESTED: { label: "Đang tìm thợ", variant: "warning" },
  },
  return: {
    REQUESTED: { label: "Chờ duyệt hoàn tiền", variant: "warning" },
  },
};

export function StatusBadge({
  status,
  domain,
}: {
  status: string;
  domain?: "booking" | "return";
}) {
  const normalized = status.toUpperCase();
  const cfg = (domain && DOMAIN_STATUS_CONFIG[domain][normalized]) ?? STATUS_CONFIG[normalized] ?? {
    label: status,
    variant: "secondary" as const,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
