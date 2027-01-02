"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { clearWebEtagStore } from "@/shared/api/http-client";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { Toaster } from "@/shared/ui/sonner";
import { ThemeProvider } from "./theme-provider";

function AuthQueryCacheSync() {
  const queryClient = useQueryClient();
  const lastUserIdRef = React.useRef<string | null | undefined>(undefined);

  React.useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      const supabase = createSupabaseBrowserClient();
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        const nextUserId = session?.user?.id ?? null;
        if (
          event === "SIGNED_OUT" ||
          (lastUserIdRef.current !== undefined && lastUserIdRef.current !== nextUserId)
        ) {
          clearWebEtagStore();
          void queryClient.cancelQueries().then(() => {
            queryClient.clear();
          });
        }
        lastUserIdRef.current = nextUserId;
      });
      subscription = data.subscription;
    } catch {
      // Ignore if Supabase env is not configured in unit tests
    }
    return () => {
      subscription?.unsubscribe();
    };
  }, [queryClient]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthQueryCacheSync />
        {children}
        <Toaster position="top-right" richColors closeButton />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
