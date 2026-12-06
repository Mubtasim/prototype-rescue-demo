#!/usr/bin/env bash
# F3 check: "members can fake their email; text fields have no length limit".
#
# Acts as a real logged-in member (same database role and JWT claims the API uses), inside one
# transaction that is ROLLED BACK: no emails, no users left behind.
#
# Usage:  ./f3-check.sh before   (expect: FAIL)
#         ./f3-check.sh after    (expect: PASS)
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: f3-check.sh before|after}
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }

out=$(docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq 2>&1' <<'SQL'
begin;
-- A member signs up through the API with a 5,000-character name (the trigger creates the profile).
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000000f3', 'authenticated', 'authenticated',
        'member@f3-check.example', jsonb_build_object('full_name', repeat('x', 5000)), now(), now());
select 'RESULT|signup_name_length|' || length(full_name) from public.profiles
 where id = '00000000-0000-0000-0000-0000000000f3';

-- From here on we are that member, exactly as the API would run their requests.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated"}', true) is not null;

do $$
declare n int;
begin
  begin
    update public.profiles set email = 'owner-support@f3-check.example'
     where id = '00000000-0000-0000-0000-0000000000f3';
    get diagnostics n = row_count;
    raise notice 'RESULT|fake_email|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|fake_email|blocked: %', sqlerrm;
  end;
  begin
    update public.profiles set full_name = repeat('y', 5000)
     where id = '00000000-0000-0000-0000-0000000000f3';
    raise notice 'RESULT|long_name|accepted';
  exception when others then
    raise notice 'RESULT|long_name|blocked: %', sqlerrm;
  end;
  begin
    update public.profiles set full_name = 'Jane Member'
     where id = '00000000-0000-0000-0000-0000000000f3';
    get diagnostics n = row_count;
    raise notice 'RESULT|normal_name|accepted (% row)', n;
  exception when others then
    raise notice 'RESULT|normal_name|blocked: %', sqlerrm;
  end;
end $$;
rollback;
SQL
)

results=$(grep -o 'RESULT|.*' <<<"$out" | sed 's/^RESULT|//')
if [ -z "$results" ]; then echo "$out"; exit 2; fi
echo "$results" | sed "s/^/[$target] /"

fail=0
name_len=$(grep '^signup_name_length|' <<<"$results" | cut -d'|' -f2)
[ "${name_len:-5000}" -le 100 ] || { echo "[$target] FAIL: signup kept a $name_len-character name"; fail=1; }
grep -q '^fake_email|blocked' <<<"$results" || { echo "[$target] FAIL: member changed their own email"; fail=1; }
grep -q '^long_name|blocked' <<<"$results" || { echo "[$target] FAIL: 5,000-character name accepted"; fail=1; }
grep -q '^normal_name|accepted (1 row)' <<<"$results" || { echo "[$target] FAIL: member cannot change their name normally"; fail=1; }
[ $fail -eq 0 ] && echo "[$target] PASS: email locked, names limited, normal edits still work"
exit $fail
