#!/usr/bin/env bash
# F4 check (SQL version; works on any project without real sign-ins):
#  a) the owner lowers a class's capacity below its current bookings
#  b) a member deletes their booking for a class that already happened
# plus the normal actions that must keep working.
#
# Acts as real logged-in users (same database role and JWT claims the API uses), inside one
# transaction that is ROLLED BACK: nothing is left behind.
#
# Usage:  ./f4-sql-check.sh before   (expect: FAIL)
#         ./f4-sql-check.sh after    (expect: PASS)
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: f4-sql-check.sh before|after}
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }

out=$(docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq 2>&1' <<'SQL'
begin;
-- Setup: an owner (admin), 6 members, a future class (capacity 6) with 5 bookings,
-- and a class that ended 2 days ago with a booking by member 6.
insert into auth.users (id, aud, role, email, created_at, updated_at)
select ('00000000-0000-0000-0000-0000000f400' || i)::uuid, 'authenticated', 'authenticated',
       'm' || i || '@f4-check.example', now(), now()
from generate_series(0, 6) i;
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000f4000', 'admin')
on conflict do nothing;
insert into public.classes (id, name, instructor, starts_at, capacity, description) values
  ('00000000-0000-0000-0000-00000000c1a5', 'F4 future', 'Test', now() + interval '3 days', 6, 'temporary'),
  ('00000000-0000-0000-0000-00000000c1a6', 'F4 past',   'Test', now() - interval '2 days', 6, 'temporary');
insert into public.bookings (class_id, user_id)
select '00000000-0000-0000-0000-00000000c1a5', ('00000000-0000-0000-0000-0000000f400' || i)::uuid
from generate_series(1, 5) i;
insert into public.bookings (class_id, user_id) values
  ('00000000-0000-0000-0000-00000000c1a6', '00000000-0000-0000-0000-0000000f4006'),
  ('00000000-0000-0000-0000-00000000c1a5', '00000000-0000-0000-0000-0000000f4006');

set local role authenticated;

-- As the owner.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000f4000","role":"authenticated"}', true) is not null;
do $$
declare n int;
begin
  begin
    update public.classes set capacity = 2 where id = '00000000-0000-0000-0000-00000000c1a5';
    get diagnostics n = row_count;
    raise notice 'RESULT|capacity_below_bookings|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|capacity_below_bookings|blocked: %', sqlerrm;
  end;
  begin
    update public.classes set capacity = 8 where id = '00000000-0000-0000-0000-00000000c1a5';
    get diagnostics n = row_count;
    raise notice 'RESULT|capacity_normal_change|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|capacity_normal_change|blocked: %', sqlerrm;
  end;
end $$;

-- As member 6.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000f4006","role":"authenticated"}', true) is not null;
do $$
declare n int;
begin
  begin
    delete from public.bookings where class_id = '00000000-0000-0000-0000-00000000c1a6'
      and user_id = '00000000-0000-0000-0000-0000000f4006';
    get diagnostics n = row_count;
    raise notice 'RESULT|delete_past_booking|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|delete_past_booking|blocked: %', sqlerrm;
  end;
  begin
    delete from public.bookings where class_id = '00000000-0000-0000-0000-00000000c1a5'
      and user_id = '00000000-0000-0000-0000-0000000f4006';
    get diagnostics n = row_count;
    raise notice 'RESULT|cancel_future_booking|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|cancel_future_booking|blocked: %', sqlerrm;
  end;
end $$;
rollback;
SQL
)

results=$(grep -o 'RESULT|.*' <<<"$out" | sed 's/^RESULT|//')
if [ -z "$results" ]; then echo "$out"; exit 2; fi
echo "$results" | sed "s/^/[$target] /"

fail=0
grep -q '^capacity_below_bookings|blocked' <<<"$results" || { echo "[$target] FAIL: capacity set below current bookings"; fail=1; }
grep -q '^delete_past_booking|blocked' <<<"$results" || { echo "[$target] FAIL: member deleted a booking for a past class"; fail=1; }
grep -q '^capacity_normal_change|accepted (1 row)' <<<"$results" || { echo "[$target] FAIL: owner cannot change capacity normally"; fail=1; }
grep -q '^cancel_future_booking|accepted (1 row)' <<<"$results" || { echo "[$target] FAIL: member cannot cancel an upcoming booking"; fail=1; }
[ $fail -eq 0 ] && echo "[$target] PASS: capacity guarded, past bookings kept, normal actions work"
exit $fail
