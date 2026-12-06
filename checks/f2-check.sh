#!/usr/bin/env bash
# F2 check: does a class show at the studio's time, whatever time zone the viewer's phone is in?
#
# Renders the app's real ClassCard component from a branch (before = "before", main =
# "after") for two classes the owner means as studio time (Zurich):
#   Mon 7 Dec 2026 07:00  (= 06:00 UTC)  "Morning Flow"
#   Sat 12 Dec 2026 19:00 (= 18:00 UTC)  "Slow Yin"
# as seen by members whose phones are in Dhaka, Zurich and Los Angeles.
# PASS = every viewer sees "07:00 Mon" and "19:00 Sat". No database, nothing left behind.
#
# Usage:  ./f2-check.sh before   (expect: FAIL)
#         ./f2-check.sh after    (expect: PASS)
set -euo pipefail
target=${1:?usage: f2-check.sh before|after}
case $target in before) ref=before ;; after) ref=main ;; *) echo "before|after"; exit 2 ;; esac

repo=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'git -C "$repo" worktree remove --force "$work/app" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

git -C "$repo" worktree add --detach -q "$work/app" "$ref"
ln -s "$repo/node_modules" "$work/app/node_modules"
cat > "$work/app/src/test/f2-check.test.tsx" <<'TS'
import { appendFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { it } from "vitest";
import { ClassCard } from "@/components/ClassCard";

it("prints what this viewer sees", () => {
  for (const [name, startsAt] of [
    ["Morning Flow", "2026-12-07T06:00:00Z"],
    ["Slow Yin", "2026-12-12T18:00:00Z"],
  ]) {
    const { container, unmount } = render(
      <ClassCard name={name} instructor="x" startsAt={startsAt} duration={60} />,
    );
    const box = container.querySelectorAll("span");
    appendFileSync(process.env["F2_OUT"]!, `${name}|${box[0]?.textContent} ${box[1]?.textContent}\n`);
    unmount();
  }
});
TS

fail=0
printf "%-20s %-14s %-14s\n" "viewer's phone" "Morning Flow" "Slow Yin"
printf "%-20s %-14s %-14s\n" "(meant)" "07:00 Mon" "19:00 Sat"
for tz in Asia/Dhaka Europe/Zurich America/Los_Angeles; do
  : > "$work/seen"
  (cd "$work/app" && F2_OUT="$work/seen" TZ=$tz npx vitest run src/test/f2-check.test.tsx >/dev/null 2>&1) || true
  mf=$(grep 'Morning Flow' "$work/seen" | cut -d'|' -f2 || true)
  sy=$(grep 'Slow Yin' "$work/seen" | cut -d'|' -f2 || true)
  [ "$mf" = "07:00 Mon" ] && [ "$sy" = "19:00 Sat" ] || fail=1
  printf "%-20s %-14s %-14s\n" "$tz" "${mf:-?}" "${sy:-?}"
done
if [ $fail = 0 ]; then echo "PASS: every viewer sees studio time"; else echo "FAIL: the time depends on the viewer's phone"; fi
