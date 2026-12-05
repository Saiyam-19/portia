"use client";

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { ConvexReactClient } from "convex/react";
import { ConvexQueryCacheProvider } from "convex-helpers/react/cache/provider";
import { type ComponentProps, useMemo } from "react";
import { authClient } from "@/lib/auth/client";

export function ConvexClientProvider({ children, initialToken }: { children: React.ReactNode; initialToken?: string | null }) {
  const client = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not configured.");
    return new ConvexReactClient(url, { initialAuthTokenReuse: true });
  }, []);
  const providerAuthClient = authClient as unknown as ComponentProps<typeof ConvexBetterAuthProvider>["authClient"];
  return <ConvexBetterAuthProvider client={client} authClient={providerAuthClient} initialToken={initialToken}>
    {/* Keeps query subscriptions alive for a few minutes after a component unmounts, so reopening a view shows its data at once. */}
    <ConvexQueryCacheProvider>{children}</ConvexQueryCacheProvider>
  </ConvexBetterAuthProvider>;
}
