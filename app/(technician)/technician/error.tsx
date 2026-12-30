"use client";

import { ErrorState } from "@/shared/ui/error-state";

export default function TechnicianPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Không thể tải dữ liệu kỹ thuật viên"
      message={error.message}
      onRetry={reset}
    />
  );
}
