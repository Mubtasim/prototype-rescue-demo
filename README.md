# Prototype rescue: a before/after audit of an AI-built app

**Lumen Yoga** is a small class-booking app for a yoga studio. Members book classes, the owner manages the schedule. I generated it with an AI app builder (Lovable) from a one-page prompt, then audited it the way I would audit a client's prototype before real users arrive. I fixed what I found, one commit per problem, each with a check that fails before and passes after.

- **Before (as generated):** https://lumen-yoga-before.vercel.app (branch [`before`](../../tree/before))
- **After (fixed):** https://lumen-yoga-after.vercel.app (branch `main`)
- **Every change, side by side:** [compare `before` → `main`](../../compare/before...main)
- **The audit report (4-page PDF, written for the studio owner):** [docs/audit-report.pdf](docs/audit-report.pdf)

Both apps run on their own Supabase project with fake data. Sign up with any email to look around.

## Scoreboard

| Check | Before | After |
|---|---|---|
| **F1** First person to sign up on a fresh deploy | becomes admin ❌ | normal member ✅ |
| **F3** Member edits their own email | allowed ❌ | refused ✅ |
| **F3** 5,000-character name | stored ❌ | limited to 100 ✅ |
| **F4** Owner sets capacity below current bookings | allowed ❌ | refused with a message ✅ |
| **F4** Member deletes a booking for a past class | allowed ❌ | refused with a message ✅ |
| **F2** "7 am Monday" class seen from Dhaka | 12:00 ❌ | 07:00 ✅ |
| **F2** "7 pm Saturday" class seen from Los Angeles | 10:00 ❌ | 19:00 ✅ |
| **F6** Member asks "is this user the admin?" | answered ❌ | only about themselves ✅ |
| **H** Standard security headers on pages | 1 of 6 ❌ | 6 of 6 ✅ |
| **CI** Checks on every push | none ❌ | type check, tests in 3 time zones, build ✅ |
| **Race** 20 members book the last spot at once | 1 booking ✅ | 1 booking ✅ |
| **Speed** Schedule queries at ~49k bookings | ~1 ms ✅ | ~1 ms ✅ |

## What the AI builder got right

Credit where it's due. These are the holes I usually look for first, and this app didn't have them:

- **Row-level security on every table.** Roles live in a separate table that members cannot write to, so a member can't promote themselves.
- **No double booking.** Booking goes through one database function that locks the class row, re-counts and checks capacity. 20 members tapping "Book" on the last spot at the same moment produced exactly 1 booking, 5 rounds out of 5.
- **Sensible constraints and indexes.** One booking per member per class, positive capacity, indexes on the columns the schedule reads. Queries stay around 1 ms with ~49,000 bookings.

## What Lovable's own security scan found

I ran Lovable's built-in scan (all automatic and advanced checks) as a second opinion:

- It **caught F1**, the most serious problem, and rated it critical (listed twice).
- It found **one thing I had missed**: any signed-in member could ask the database whether another user is an admin. Small, but real, so I fixed it as F6.
- It **did not flag** F2, F3, F4 or the missing security headers. Those are about the app's rules and its data staying consistent, which a scanner can't know. You find them by reading the code and testing how the app behaves.

The scan is worth running. It's a good start, not a full review.

## What it missed, and the fixes

Each fix is one commit with a database migration or code change, plus the check that proves it.

1. **F1: the first sign-up becomes the owner** ([commit](../../commit/e16a3be)). A sign-up trigger made the first account admin. On a fresh deploy, whoever finds the URL first owns the studio. Now nobody becomes admin by signing up. The owner is granted by name with `select public.grant_admin('owner@example.com')`.
2. **F3: members could rewrite their profile** ([commit](../../commit/dc7e4a4)). A member could change the email the owner sees in the member list, and no text field had a length limit. The email now always comes from the sign-in account, and names and descriptions have limits.
3. **F4: the data could contradict itself** ([commit](../../commit/ebef0c1)). The owner could set capacity below the number already booked, and members could delete bookings for classes that already happened, which erases attendance history. Both are now refused in the database with a clear message, using the same row lock as booking so there is no race.
4. **F2: class times followed the viewer's phone** ([commit](../../commit/3a2eab5)). "Morning Flow, 7 am" showed as 12:00 in Dhaka, and Saturday evening's class landed on Sunday, a day the studio is closed. The studio now has one time zone (`VITE_STUDIO_TIME_ZONE`, Zurich in this demo). Times, days and weeks are shown and entered on the studio's clock, using the browser's built-in `Intl` and no new dependency.
5. **H: no security headers** ([commit](../../commit/49914ba)). Added Content-Security-Policy (a fresh nonce per request and `'strict-dynamic'`, no `'unsafe-inline'`), frame protection, nosniff, Referrer-Policy and Permissions-Policy. They are set in the app's own server, so they work on any host.
6. **F6: members could probe who the admin is** ([commit](../../commit/4e9e712)). The role-check function behind the access rules could be called by any member with any user id. It now answers only about the caller. The access rules always ask about the caller anyway, so they work as before. (Found by Lovable's scan.)
7. **CI** ([commit](../../commit/4b8afc2)). GitHub Actions runs the type check, the tests under UTC, Dhaka and Los Angeles time (so a time zone bug can't hide behind the CI machine's clock), and a production build.

## Run the checks yourself

The scripts are in [`checks/`](checks). Each one takes `before` or `after` and prints PASS or FAIL. The database checks run inside a transaction that is rolled back, so they leave nothing behind.

```bash
# Needs Docker (for psql) and Node. Put each project's DATABASE_URL, SUPABASE_URL and
# SUPABASE_PUBLISHABLE_KEY in .env.before / .env.after at the repo root (git-ignored).
checks/f1-check.sh before      # FAIL: the stranger became admin
checks/f1-check.sh after       # PASS: the stranger is a normal member
checks/f2-check.sh after       # renders the real ClassCard as seen from Dhaka, Zurich, LA
checks/f3-check.sh after
checks/f4-sql-check.sh after
checks/f6-check.sh after
checks/h-check.sh https://lumen-yoga-after.vercel.app
checks/speed-check.sh after    # ~49k bookings in a rolled-back transaction
```

## Run the app

```bash
cp .env.example .env           # your own Supabase project
bun install
# apply drizzle/migrations/*.sql to your database in order
bun run dev
```

Stack (as generated): TanStack Start (React, server rendering), Vite, Supabase (Postgres, Auth, row-level security), Drizzle migrations, Tailwind.

## About this demo

The "before" app was generated with an AI app builder on purpose and is kept unchanged (only Lovable's `.env` was removed). The fixes, tests and measurements are mine, done with AI coding tools under my review.

Built by [Mubtasim Shahriar](https://mubtasim-portfolio.vercel.app). I help founders take AI-built prototypes to production.
