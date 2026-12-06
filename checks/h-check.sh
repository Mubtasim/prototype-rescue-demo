#!/usr/bin/env bash
# H check: the 6 standard security headers on the app's pages.
# PASS = all 6 present and the CSP doesn't allow inline scripts ('unsafe-inline' / 'unsafe-eval').
#
# Usage:  ./h-check.sh https://lumen-yoga-before.vercel.app/auth   (expect: FAIL, 1/6)
#         ./h-check.sh http://localhost:3917/auth                  (after build; expect: PASS, 6/6)
set -euo pipefail
url=${1:?usage: h-check.sh URL}
h=$(curl -s -D - -o /dev/null "$url" | tr -d '\r' | tr 'A-Z' 'a-z')
n=0
for name in content-security-policy strict-transport-security x-frame-options x-content-type-options referrer-policy permissions-policy; do
  if grep -q "^$name:" <<<"$h"; then echo "  ✓ $name"; n=$((n+1)); else echo "  ✗ $name"; fi
done
csp=$(grep '^content-security-policy:' <<<"$h" || true)
weak=0
if [ -n "$csp" ] && grep -oE "script-src[^;]*" <<<"$csp" | grep -qE "unsafe-inline|unsafe-eval"; then weak=1; echo "  ✗ CSP allows inline scripts"; fi
echo "$n of 6 headers"
if [ $n = 6 ] && [ $weak = 0 ]; then echo PASS; else echo FAIL; fi
