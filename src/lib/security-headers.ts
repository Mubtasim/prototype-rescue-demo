/**
 * Security headers for every response the app's server sends.
 *
 * Set here (in the app) rather than in one host's config file, so they apply on any host.
 *
 * The Content-Security-Policy is nonce-based: the server makes a fresh random value per page,
 * TanStack puts it on its own inline scripts (src/router.tsx), and the browser runs only
 * scripts that carry it or that those scripts load ('strict-dynamic'). An injected
 * <script> or onclick="…" can't run, which is the main defence if a bug ever lets user text
 * into the page.
 */

export const NONCE_HEADER = "x-csp-nonce";

export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(nonce: string, supabaseUrl: string | undefined): string {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : null;
  const connect = ["'self'"];
  if (supabase) connect.push(supabase.origin, `wss://${supabase.host}`);
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    // Inline style attributes come from React and the UI library (positions of menus, toasts);
    // they can't run code. Fonts come from Google Fonts.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    `connect-src ${connect.join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Headers for every response (pages, API calls, errors). */
export const BASE_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

/** Returns the response with security headers added (CSP only on HTML pages). */
export function withSecurityHeaders(
  response: Response,
  nonce: string,
  supabaseUrl: string | undefined,
): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BASE_HEADERS)) headers.set(name, value);
  if ((headers.get("content-type") ?? "").includes("text/html")) {
    headers.set("content-security-policy", contentSecurityPolicy(nonce, supabaseUrl));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
