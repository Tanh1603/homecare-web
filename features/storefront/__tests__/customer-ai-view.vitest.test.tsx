import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CustomerAiView } from "../components/customer-ai-view";

const mocks = vi.hoisted(() => ({
  listAiConversations: vi.fn(),
  listAiMessages: vi.fn(),
  createAiConversation: vi.fn(),
  updateAiConversation: vi.fn(),
  deleteAiConversation: vi.fn(),
  createAiRun: vi.fn(),
  getService: vi.fn(),
  listAddresses: vi.fn(),
  listDevices: vi.fn(),
  previewBookingAvailability: vi.fn(),
  createBooking: vi.fn(),
  getBooking: vi.fn(),
}));

vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    listAiConversations: mocks.listAiConversations,
    listAiMessages: mocks.listAiMessages,
    createAiConversation: mocks.createAiConversation,
    updateAiConversation: mocks.updateAiConversation,
    deleteAiConversation: mocks.deleteAiConversation,
    createAiRun: mocks.createAiRun,
    getService: mocks.getService,
    listAddresses: mocks.listAddresses,
    listDevices: mocks.listDevices,
    previewBookingAvailability: mocks.previewBookingAvailability,
    createBooking: mocks.createBooking,
    getBooking: mocks.getBooking,
  },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function renderAi() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CustomerAiView />
    </QueryClientProvider>
  );
}

describe("CustomerAiView polling, inline booking & conversational UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.listAiConversations.mockResolvedValue([{ id: "conv-1", title: "Tư vấn máy lạnh" }]);
    mocks.getService.mockResolvedValue({
      id: "svc-1",
      providerId: "prov-1",
      providerName: "Điện Lạnh Bách Khoa Sài Gòn",
      name: "Vệ sinh máy lạnh 1 HP",
      category: "AC_CLEANING_MAINTENANCE",
      description: "Vệ sinh dàn lạnh, dàn nóng và kiểm tra gas chuẩn hãng.",
      basePrice: 250000,
      priceType: "FIXED",
      estimatedDurationMinutes: 60,
      inspectionFeePolicy: "NO_FEE",
      workmanshipDurationDays: 30,
    });
    mocks.listAddresses.mockResolvedValue([
      {
        id: "addr-1",
        label: "Nhà chính",
        addressLine: "123 Lê Lợi",
        provinceName: "TP.HCM",
        defaultShipping: true,
      },
    ]);
    mocks.listDevices.mockResolvedValue([]);
    mocks.previewBookingAvailability.mockResolvedValue({
      status: "AVAILABLE",
      messages: [],
    });
    mocks.createBooking.mockResolvedValue({
      id: "bk-12345678-aaaa",
      status: "PENDING",
    });
    mocks.getBooking.mockResolvedValue({
      id: "bk-12345678-aaaa",
      status: "COMMITTED",
      address: "123 Lê Lợi, TP.HCM",
      assignedTechnicianName: "KTV Nguyễn Văn A",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("continues polling past 8 seconds until AI completes and unlocks input", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let callCount = 0;
    mocks.listAiMessages.mockImplementation(async () => {
      callCount += 1;
      if (callCount < 6) {
        return {
          conversation_id: "conv-1",
          version: 1,
          busy: true,
          active_run_id: "run-1",
          items: [
            {
              run_id: "run-1",
              message_id: "msg-1",
              version: 1,
              prompt: "Máy lạnh không mát",
              reply: null,
              status: "RUNNING",
              created_at: "2026-12-26T10:00:00Z",
            },
          ],
          has_more: false,
        };
      }
      return {
        conversation_id: "conv-1",
        version: 2,
        busy: false,
        active_run_id: null,
        items: [
          {
            run_id: "run-1",
            message_id: "msg-1",
            version: 2,
            prompt: "Máy lạnh không mát",
            reply: "Bạn nên kiểm tra gas và vệ sinh dàn lạnh.",
            status: "COMPLETED",
            created_at: "2026-12-26T10:00:00Z",
          },
        ],
        has_more: false,
      };
    });

    renderAi();

    await waitFor(() => {
      expect(screen.getByText(/Đang xử lý/i)).toBeInTheDocument();
    });

    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(2100);
    }

    await waitFor(() => {
      expect(screen.getByText("Bạn nên kiểm tra gas và vệ sinh dàn lạnh.")).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Mô tả thiết bị/i)).not.toBeDisabled();
  });

  it("renders failed AI run cleanly and keeps input unlocked for retry", async () => {
    mocks.listAiMessages.mockResolvedValue({
      conversation_id: "conv-1",
      version: 2,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: "run-2",
          message_id: "msg-2",
          version: 2,
          prompt: "Sửa máy giặt",
          reply: null,
          status: "FAILED",
          created_at: "2026-12-26T10:05:00Z",
        },
      ],
      has_more: false,
    });

    renderAi();

    await waitFor(() => {
      expect(screen.getByText(/Trợ lý gặp lỗi khi xử lý lượt này/i)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Mô tả thiết bị/i)).not.toBeDisabled();
  });

  it("expands service details inline, submits inline booking without dialog, and tracks inline", async () => {
    mocks.listAiMessages.mockResolvedValue({
      conversation_id: "conv-1",
      version: 2,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: "run-3",
          message_id: "msg-3",
          version: 2,
          prompt: "Tìm dịch vụ vệ sinh máy lạnh chiều mai",
          reply: "Tôi tìm thấy dịch vụ phù hợp.",
          status: "COMPLETED",
          ui_blocks: [
            {
              type: "service_card",
              resource_id: "svc-1",
              title: "Vệ sinh máy lạnh 1 HP",
              subtitle: "Điện Lạnh Bách Khoa Sài Gòn",
              price_type: "FIXED",
              price_vnd: 250000,
              duration_minutes: 60,
            },
          ],
          created_at: "2026-12-26T10:10:00Z",
        },
      ],
      has_more: false,
    });

    renderAi();

    // 1. Expand service details inline
    const detailBtn = await screen.findByRole("button", { name: /Xem chi tiết/i });
    fireEvent.click(detailBtn);
    await waitFor(() => {
      expect(
        screen.getByText("Vệ sinh dàn lạnh, dàn nóng và kiểm tra gas chuẩn hãng.")
      ).toBeInTheDocument();
    });

    // 2. Click "Đặt lịch ngay" -> inline form renders directly in timeline (NO dialog!)
    fireEvent.click(screen.getByRole("button", { name: /Đặt lịch ngay/i }));
    await waitFor(() => {
      expect(screen.getByTestId("ai-inline-booking-form")).toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // 3. Confirm booking -> form replaced by read-only Result Card
    const confirmBtn = await screen.findByRole("button", { name: /Xác nhận đặt lịch/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mocks.createBooking).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("ai-inline-booking-result")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("ai-inline-booking-form")).not.toBeInTheDocument();
    expect(screen.getByText(/BK-12345/i)).toBeInTheDocument();

    // 4. Inline tracking fetches authoritative Java booking state
    fireEvent.click(screen.getByRole("button", { name: /Theo dõi lịch hẹn/i }));
    await waitFor(() => {
      expect(mocks.getBooking).toHaveBeenCalledWith("bk-12345678-aaaa");
      expect(screen.getByText(/KTV Nguyễn Văn A/i)).toBeInTheDocument();
    });
  });

  it("handles OK shortcut safely: opens inline form for 1 proposal without auto-submitting, asks clarification for 2", async () => {
    mocks.listAiMessages.mockResolvedValue({
      conversation_id: "conv-1",
      version: 2,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: "run-4",
          message_id: "msg-4",
          version: 2,
          prompt: "Tìm dịch vụ máy lạnh",
          reply: "Có 2 dịch vụ phù hợp.",
          status: "COMPLETED",
          ui_blocks: [
            { type: "service_card", resource_id: "svc-1", title: "Dịch vụ 1", price_type: "FIXED" },
            { type: "service_card", resource_id: "svc-2", title: "Dịch vụ 2", price_type: "FIXED" },
          ],
          created_at: "2026-12-26T10:15:00Z",
        },
      ],
      has_more: false,
    });

    renderAi();
    await screen.findByText("Dịch vụ 1");

    const input = screen.getByPlaceholderText(/Mô tả thiết bị/i);
    fireEvent.change(input, { target: { value: "OK" } });
    fireEvent.click(screen.getByRole("button", { name: /Gửi/i }));

    await waitFor(() => {
      expect(screen.getByText(/Hiện có 2 dịch vụ đang được gợi ý/i)).toBeInTheDocument();
    });
    expect(mocks.createBooking).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ai-inline-booking-form")).not.toBeInTheDocument();
  });

  it("shows chat skeleton instead of flashing welcome on initial boot and auto-resumes busy conversation", async () => {
    let resolveConvs!: (items: Array<Record<string, unknown>>) => void;
    mocks.listAiConversations.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConvs = resolve;
        })
    );
    mocks.listAiMessages.mockResolvedValue({
      conversation_id: "conv-busy",
      version: 1,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: "run-b1",
          message_id: "msg-b1",
          version: 1,
          prompt: "Đang kiểm tra tủ lạnh",
          reply: "Tủ lạnh cần kiểm tra gioăng cửa.",
          status: "COMPLETED",
          created_at: "2026-12-26T10:20:00Z",
        },
      ],
      has_more: false,
    });

    renderAi();

    // During initial boot: Skeleton renders and Welcome does NOT flash
    expect(screen.getByTestId("ai-chat-skeleton")).toBeInTheDocument();
    expect(
      screen.queryByText(/Tôi có thể giúp gì cho thiết bị nhà bạn/i)
    ).not.toBeInTheDocument();

    // Resolve with conv-old first, conv-busy second -> must prioritize conv-busy
    resolveConvs([
      { id: "conv-old", title: "Hội thoại cũ", busy: false },
      { id: "conv-busy", title: "Hội thoại đang chạy", busy: true, active_run_id: "run-b1" },
    ]);

    await waitFor(() => {
      expect(mocks.listAiMessages).toHaveBeenCalledWith("conv-busy");
      expect(screen.getByText("Tủ lạnh cần kiểm tra gioăng cửa.")).toBeInTheDocument();
    });
  });

  it("switches to draft new chat instantly without POST and deletes active conversation optimistically without 404", async () => {
    let resolveDelete!: (v: { deleted: boolean }) => void;
    mocks.listAiConversations.mockResolvedValue([
      { id: "conv-1", title: "Tư vấn máy lạnh" },
      { id: "conv-2", title: "Tư vấn máy giặt" },
    ]);
    mocks.listAiMessages.mockImplementation(async (convId: string) => ({
      conversation_id: convId,
      version: 1,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: `run-${convId}`,
          message_id: `msg-${convId}`,
          version: 1,
          prompt: `Tin nhắn ${convId}`,
          reply: `Phản hồi ${convId}`,
          status: "COMPLETED",
          created_at: "2026-12-26T10:00:00Z",
        },
      ],
      has_more: false,
    }));
    mocks.deleteAiConversation.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
    );

    renderAi();
    await screen.findByText("Phản hồi conv-1");

    // 1. Clicking "Cuộc trò chuyện mới" opens Welcome immediately with zero API POST
    fireEvent.click(screen.getByRole("button", { name: "Cuộc trò chuyện mới" }));
    await waitFor(() => {
      expect(
        screen.getByText(/Tôi có thể giúp gì cho thiết bị nhà bạn/i)
      ).toBeInTheDocument();
    });
    expect(mocks.createAiConversation).not.toHaveBeenCalled();

    // 2. Re-select conv-1, open ⋯ menu, confirm delete -> immediately switches to conv-2 while DELETE is still in-flight
    fireEvent.click(screen.getByRole("button", { name: "Tư vấn máy lạnh" }));
    await screen.findByText("Phản hồi conv-1");

    const trigger = screen.getByRole("button", {
      name: "Tùy chọn cho Tư vấn máy lạnh",
    });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);

    const deleteItem = await screen.findByRole("menuitem", {
      name: /Xóa cuộc trò chuyện/i,
    });
    fireEvent.click(deleteItem);

    // Confirm inside dialog
    const confirmBtn = await screen.findByRole("button", {
      name: "Xóa cuộc trò chuyện",
    });
    mocks.listAiConversations.mockResolvedValue([
      { id: "conv-2", title: "Tư vấn máy giặt" },
    ]);
    fireEvent.click(confirmBtn);

    // Immediately removed from sidebar and switched to conv-2 BEFORE resolveDelete() fires!
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Tư vấn máy lạnh" })).not.toBeInTheDocument();
      expect(screen.getByText("Phản hồi conv-2")).toBeInTheDocument();
    });
    expect(mocks.deleteAiConversation).toHaveBeenCalledWith("conv-1");
    resolveDelete({ deleted: true });
  });

  it("latches auto-resumed active chat so pinning another thread or searching never hijacks it, and rollback never overrides manual switch", async () => {
    let rejectDelete!: (err: Error) => void;
    mocks.listAiConversations.mockImplementation(async (q?: string) => {
      if (q) {
        return [{ id: "conv-2", title: "Tư vấn máy giặt", pinned: false }];
      }
      return [
        { id: "conv-1", title: "Tư vấn máy lạnh", pinned: false },
        { id: "conv-2", title: "Tư vấn máy giặt", pinned: false },
        { id: "conv-3", title: "Tư vấn tủ lạnh", pinned: false },
      ];
    });
    mocks.listAiMessages.mockImplementation(async (convId: string) => ({
      conversation_id: convId,
      version: 1,
      busy: false,
      active_run_id: null,
      items: [
        {
          run_id: `run-${convId}`,
          message_id: `msg-${convId}`,
          version: 1,
          prompt: `Tin nhắn ${convId}`,
          reply: `Phản hồi ${convId}`,
          status: "COMPLETED",
          created_at: "2026-12-26T10:00:00Z",
        },
      ],
      has_more: false,
    }));
    mocks.updateAiConversation.mockResolvedValue({
      id: "conv-2",
      title: "Tư vấn máy giặt",
      pinned: true,
    });
    mocks.deleteAiConversation.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectDelete = reject;
        })
    );

    renderAi();
    await screen.findByText("Phản hồi conv-1");

    // 1. Pin conv-2 -> conv-2 moves to top, but active chat MUST remain conv-1
    const pinMenu = screen.getByRole("button", {
      name: "Tùy chọn cho Tư vấn máy giặt",
    });
    fireEvent.pointerDown(pinMenu, { button: 0, ctrlKey: false });
    fireEvent.click(pinMenu);
    fireEvent.click(await screen.findByRole("menuitem", { name: /Ghim lên đầu/i }));

    await waitFor(() => {
      expect(mocks.updateAiConversation).toHaveBeenCalledWith("conv-2", {
        pinned: true,
      });
    });
    expect(screen.getByText("Phản hồi conv-1")).toBeInTheDocument();

    // 2. Delete active conv-1 -> optimistically switches to conv-2; user manually clicks conv-3 BEFORE delete rejects
    const delMenu = screen.getByRole("button", {
      name: "Tùy chọn cho Tư vấn máy lạnh",
    });
    fireEvent.pointerDown(delMenu, { button: 0, ctrlKey: false });
    fireEvent.click(delMenu);
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Xóa cuộc trò chuyện/i })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Xóa cuộc trò chuyện" })
    );

    await screen.findByText("Phản hồi conv-2");
    fireEvent.click(screen.getByRole("button", { name: "Tư vấn tủ lạnh" }));
    await screen.findByText("Phản hồi conv-3");

    // Reject delete -> conv-1 returns in sidebar, but active chat MUST stay on conv-3
    rejectDelete(new Error("Network error"));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Tư vấn máy lạnh" })
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Phản hồi conv-3")).toBeInTheDocument();
  });
});
