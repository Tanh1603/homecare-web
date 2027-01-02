"use client";

import type { QueryClient } from "@tanstack/react-query";
import { clearWebEtagStore } from "@/shared/api/http-client";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";

/**
 * Unified client sign-out:
 * 1. Cancel in-flight React Query fetches & clear cache + ETag store.
 * 2. Clear HttpOnly active-organization cookie via DELETE /api/org/active.
 * 3. Sign out of Supabase browser session.
 * 4. Hard-navigate to /login to flush Next.js Router Cache & client state.
 */
export async function signOutAndRedirect(
  queryClient?: QueryClient,
  redirectTo = "/login"
): Promise<void> {
  clearWebEtagStore();
  if (queryClient) {
    await queryClient.cancelQueries().catch(() => undefined);
    queryClient.clear();
  }
  await fetch("/api/org/active", { method: "DELETE" }).catch(() => undefined);
  try {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore if client session is already cleared
  }
  if (typeof window !== "undefined") {
    window.location.assign(redirectTo);
  }
}
