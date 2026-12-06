#!/usr/bin/env bash
# F5 speed check: the app's queries on a studio with ~3 years of history
# (2,000 members, ~4,200 classes, ~50,000 bookings), as a member and as the owner,
# through Row Level Security exactly like the API. One transaction, ROLLED BACK.
# Each query runs 30 times; prints median and slowest in ms.
# PASS = every median under 50 ms (the database part of a page load).
#
# Usage: ./speed-check.sh before|after
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: speed-check.sh before|after}
docker run --rm -i --env-file ../.env.$target postgres:17 sh -c 'psql "$DATABASE_URL" -Atq -v ON_ERROR_STOP=1' <<'SQL'
begin;
set local statement_timeout = '120s';
-- 2,000 members (sign-up trigger makes profiles + roles); member 1 is the one we measure.
insert into auth.users (id, aud, role, email, created_at, updated_at)
select ('00000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, 'authenticated', 'authenticated',
       's' || i || '@speed-check.example', now() - interval '3 years', now()
from generate_series(1, 2000) i;
-- Owner for the admin view.
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-000000000002', 'admin');
-- Two classes a day for ~3 years back and 2 weeks ahead, three rooms' worth on weekdays.
insert into public.classes (name, instructor, starts_at, duration_minutes, capacity, description)
select 'Speed ' || d || '-' || s, 'Teacher', date_trunc('day', now()) + d * interval '1 day' + (6 + s * 3) * interval '1 hour',
       60, 14, 'speed check'
from generate_series(-1080, 14) d, generate_series(0, 3) s
where s < 2 or extract(isodow from now() + d * interval '1 day') < 6;
-- ~12 bookings per class from random members; member 1 books often (heavy user).
insert into public.bookings (class_id, user_id, created_at)
select c.id, ('00000000-0000-0000-0000-' || lpad(u::text, 12, '0'))::uuid, c.starts_at - interval '2 days'
from public.classes c
cross join lateral (select distinct 1 + floor(random() * 2000)::int u from generate_series(1, 13)) r
where c.description = 'speed check'
on conflict do nothing;
insert into public.bookings (class_id, user_id)
select id, '00000000-0000-0000-0000-000000000001' from public.classes
where description = 'speed check' and random() < 0.15 on conflict do nothing;
analyze public.classes; analyze public.bookings; analyze public.profiles; analyze public.user_roles;
select 'data: ' || (select count(*) from public.profiles) || ' profiles, '
  || (select count(*) from public.classes) || ' classes, ' || (select count(*) from public.bookings) || ' bookings';

create temp table timings (q text, ms numeric) on commit drop;
grant all on timings to authenticated;
create function pg_temp.measure(_q text, _sql text, _user uuid) returns void language plpgsql as $$
declare t0 timestamptz; i int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', _user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  for i in 1..30 loop
    t0 := clock_timestamp();
    execute _sql;
    insert into timings values (_q, extract(epoch from clock_timestamp() - t0) * 1000);
  end loop;
  perform set_config('role', 'postgres', true);
end $$;

select pg_temp.measure('member: schedule (2 weeks)',
  $q$ select count(*) from public.class_schedule(date_trunc('week', now()), date_trunc('week', now()) + interval '14 days') $q$,
  '00000000-0000-0000-0000-000000000001');
select pg_temp.measure('member: my bookings',
  $q$ select count(*) from public.bookings b join public.classes c on c.id = b.class_id where c.starts_at >= now() $q$,
  '00000000-0000-0000-0000-000000000001');
select pg_temp.measure('owner: classes + who booked',
  $q$ select count(*) from public.classes c left join public.bookings b on b.class_id = c.id
      left join public.profiles p on p.id = b.user_id where c.starts_at >= now() - interval '7 days' $q$,
  '00000000-0000-0000-0000-000000000002');
select pg_temp.measure('owner: member list',
  $q$ select count(*) from (select * from public.profiles order by created_at desc) x $q$,
  '00000000-0000-0000-0000-000000000002');

select rpad(q, 30) || ' median ' || lpad(round(percentile_cont(0.5) within group (order by ms)::numeric, 1)::text, 6)
  || ' ms   slowest ' || lpad(round(max(ms), 1)::text, 6) || ' ms'
from timings group by q order by q;
select case when max(m) < 50 then 'PASS: every median under 50 ms' else 'FAIL: a median is 50 ms or more' end
from (select percentile_cont(0.5) within group (order by ms) m from timings group by q) x;
rollback;
SQL
