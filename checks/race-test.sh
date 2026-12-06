#!/usr/bin/env bash
# Race test wrapper: creates ROUNDS hidden test classes with CAPACITY spots (starting in 30 days),
# runs one simultaneous booking burst per class (members sign in once), counts the bookings
# in the database per class, then deletes the test classes.
# Needs the 20 demo members (seed-members.mjs) on the target project.
# Usage: CAPACITY=1 MEMBERS=20 TAPS=0 ROUNDS=5 ./race-test.sh [before|after]
set -euo pipefail
cd "$(dirname "$0")"
target=${1:-before}
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }
CAPACITY=${CAPACITY:-1}; MEMBERS=${MEMBERS:-20}; TAPS=${TAPS:-0}; ROUNDS=${ROUNDS:-5}
export SUPABASE_URL=$(grep '^SUPABASE_URL=' "$envfile" | cut -d= -f2-)
export SUPABASE_PUBLISHABLE_KEY=$(grep '^SUPABASE_PUBLISHABLE_KEY=' "$envfile" | cut -d= -f2-)
sql() { docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq -v ON_ERROR_STOP=1'; }

ids=$(echo "insert into public.classes (name, instructor, starts_at, capacity, description)
  select 'Race test', 'Test', now() + interval '30 days', $CAPACITY, 'temporary'
  from generate_series(1, $ROUNDS) returning id;" | sql | paste -sd, -)
trap 'echo "delete from public.classes where name = '"'"'Race test'"'"' and description = '"'"'temporary'"'"';" | sql' EXIT

node race-test.mjs "$ids" "$MEMBERS" "$TAPS"
echo "rows in DB per test class (capacity $CAPACITY):"
echo "select count(b.id) from public.classes c left join public.bookings b on b.class_id = c.id
      where c.id in ($(echo "$ids" | sed "s/[^,]*/'&'/g")) group by c.id, c.created_at order by c.created_at;" | sql | paste -sd' ' -
