import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  AiExpandableOrderCard,
  formatOrderStatusVi,
  formatPaymentStatusVi,
} from "../components/ai-inline-cards";

describe("AI order status localization", () => {
  afterEach(() => cleanup());

  it("formats order and payment statuses in Vietnamese including SUCCEEDED", () => {
    expect(formatOrderStatusVi("CONFIRMED")).toBe("Đã xác nhận");
    expect(formatOrderStatusVi("DELIVERED")).toBe("Đã giao hàng");
    expect(formatOrderStatusVi("PENDING_PAYMENT")).toBe("Chờ thanh toán");
    expect(formatPaymentStatusVi("UNPAID")).toBe("Chưa thanh toán");
    expect(formatPaymentStatusVi("PAID")).toBe("Đã thanh toán");
    expect(formatPaymentStatusVi("SUCCEEDED")).toBe("Đã thanh toán");
  });

  it("translates order and payment status tokens inside AiExpandableOrderCard subtitle", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AiExpandableOrderCard
          block={{
            type: "order_card",
            title: "Đơn hàng #1234",
            subtitle: "DELIVERED · VNPAY · SUCCEEDED",
            status: "DELIVERED",
            price_vnd: 325000,
          }}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText(/Đã giao hàng · VNPAY · Đã thanh toán/)).toBeTruthy();
    expect(screen.getByText("Đã giao hàng")).toBeTruthy();
    expect(screen.queryByText(/SUCCEEDED/)).toBeNull();
    expect(screen.queryByText(/DELIVERED/)).toBeNull();
  });
});
