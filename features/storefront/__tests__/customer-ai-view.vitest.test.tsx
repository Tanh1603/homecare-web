import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CustomerAiView } from "../components/customer-ai-view";

const mocks = vi.hoisted(() => ({
  listAiConversations: vi.fn(),
  listAiMessages: vi.fn(),
  createAiConversation: vi.fn(),
  createAiRun: vi.fn(),
}));

vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    listAiConversations: mocks.listAiConversations,
    listAiMessages: mocks.listAiMessages,
    createAiConversation: mocks.createAiConversation,
    createAiRun: mocks.createAiRun,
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

describe("CustomerAiView polling & failure handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listAiConversations.mockResolvedValue([{ id: "conv-1", title: "Tư vấn máy lạnh" }]);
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

    // Advance 12 seconds (>8s) across 6 polling intervals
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
});
