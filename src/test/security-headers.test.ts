import { describe, expect, it } from "vitest";
import {
  BASE_HEADERS,
  contentSecurityPolicy,
  newNonce,
  withSecurityHeaders,
} from "@/lib/security-headers";

const SUPABASE = "https://abcd.supabase.co";

describe("nonce", () => {
  it("is random, 128 bits, base64", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(a);
  });
});

describe("content security policy", () => {
  const csp = contentSecurityPolicy("N0nce", SUPABASE);
  it("runs only scripts with this page's nonce", () => {
    expect(csp).toContain("script-src 'nonce-N0nce' 'strict-dynamic'");
    expect(csp).not.toContain("'unsafe-inline' 'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
  });
  it("lets the app talk only to itself and its Supabase project", () => {
    expect(csp).toContain("connect-src 'self' https://abcd.supabase.co wss://abcd.supabase.co");
  });
  it("forbids framing, plugins and base-tag tricks", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
  });
});

describe("withSecurityHeaders", () => {
  it("adds all six headers to a page", () => {
    const res = withSecurityHeaders(
      new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } }),
      "abc",
      SUPABASE,
    );
    for (const name of Object.keys(BASE_HEADERS)) expect(res.headers.get(name)).toBeTruthy();
    expect(res.headers.get("content-security-policy")).toContain("'nonce-abc'");
  });
  it("keeps status, body and other headers (redirects too)", async () => {
    const res = withSecurityHeaders(
      new Response(null, { status: 307, headers: { location: "/auth" } }),
      "abc",
      SUPABASE,
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/auth");
    expect(res.headers.get("content-security-policy")).toBeNull(); // not a page
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
