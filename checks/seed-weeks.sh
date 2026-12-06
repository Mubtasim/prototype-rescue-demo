#!/usr/bin/env bash
# Add more weeks of the two sample classes (Mon–Sat, closed Sunday), so the demo
# schedule never runs empty. Safe to re-run: a day that already has the class is skipped.
#
#   before: keeps Lovable's original seed style (07:00 / 19:00 written as UTC: the F2 bug stays visible)
#   after:  07:00 / 19:00 on the studio's clock (Europe/Zurich, same as VITE_STUDIO_TIME_ZONE)
#
# Usage:  ./seed-weeks.sh before|after [last-date, default 2027-03-06]
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: seed-weeks.sh before|after [YYYY-MM-DD]}
until_date=${2:-2027-03-06}
[[ $until_date =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "bad date: $until_date"; exit 2; }
case $target in
  before) zone=UTC ;;
  after)  zone=Europe/Zurich ;;
  *) echo "target must be before or after"; exit 2 ;;
esac
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }

docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq -v ON_ERROR_STOP=1' <<SQL
with days as (
  select d::date as day
  from generate_series(current_date, date '$until_date', interval '1 day') d
  where extract(isodow from d) <> 7
), wanted as (
  select v.name, v.instructor, (day + v.t) at time zone '$zone' as starts_at, v.dur, v.cap, v.descr
  from days
  cross join (values
    ('Morning Flow', 'Maya Chen', time '07:00', 60, 14, 'A gentle vinyasa to wake up body and breath.'),
    ('Slow Yin', 'Daniel Ortiz', time '19:00', 75, 12, 'Long, quiet holds to release deep tension.')
  ) as v(name, instructor, t, dur, cap, descr)
), added as (
  insert into public.classes (name, instructor, starts_at, duration_minutes, capacity, description)
  select w.name, w.instructor, w.starts_at, w.dur, w.cap, w.descr
  from wanted w
  where not exists (
    select 1 from public.classes c
    where c.name = w.name
      and (c.starts_at at time zone '$zone')::date = (w.starts_at at time zone '$zone')::date
  )
  returning 1
)
select '$target: added ' || count(*) || ' classes through $until_date' from added;
select 'total ' || count(*) || ', last ' || max(starts_at at time zone '$zone') || ' ($zone)' from public.classes;
SQL
