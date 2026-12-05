import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { NONCE_HEADER } from "./lib/security-headers";
import { routeTree } from "./routeTree.gen";

// The per-request CSP nonce made in src/server.ts; TanStack adds it to its inline scripts.
const cspNonce = createIsomorphicFn()
  .server(() => getRequest().headers.get(NONCE_HEADER) ?? undefined)
  .client(() => undefined);

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();
  const nonce = cspNonce();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
    ...(nonce ? { ssr: { nonce } } : {}),
  });

  return router;
};
