"use client";

import { ErrorState } from "@/shared/ui/error-state";

export default function CustomerPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <ErrorState
        title="Không thể tải trang HomeCare"
        message={error.message}
        onRetry={reset}
      />
    </div>
  );
}
