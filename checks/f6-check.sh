#!/usr/bin/env bash
# F6 check: can a signed-in member find out whether another user is an admin?
#
# Acts as a real signed-in member (same database role and JWT claims the API uses) inside one
# transaction that is ROLLED BACK: nothing is left behind.
#   PASS = asking about the owner returns false, while the owner still gets owner access
#          (the access rules keep working).
#
# Usage:  ./f6-check.sh before   (expect: FAIL)
#         ./f6-check.sh after    (expect: PASS)
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: f6-check.sh before|after}
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }

out=$(docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq 2>&1' <<'SQL'
begin;
insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000f6000', 'authenticated', 'authenticated', 'owner@f6-check.example', now(), now()),
  ('00000000-0000-0000-0000-0000000f6001', 'authenticated', 'authenticated', 'member@f6-check.example', now(), now());
delete from public.user_roles where user_id = '00000000-0000-0000-0000-0000000f6000';
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000f6000', 'admin');
set local role authenticated;

-- As the member: ask about the owner (what POST /rest/v1/rpc/has_role does).
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000f6001","role":"authenticated"}', true) is not null;
select 'RESULT|member_asks_about_owner|' || public.has_role('00000000-0000-0000-0000-0000000f6000', 'admin');

-- As the owner: owner-only rules must still work (sees every profile, not just their own).
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000f6000","role":"authenticated"}', true) is not null;
select 'RESULT|owner_is_admin_for_self|' || public.has_role('00000000-0000-0000-0000-0000000f6000', 'admin');
select 'RESULT|owner_sees_other_profiles|' || (count(*) > 1) from public.profiles;
rollback;
SQL
)

results=$(grep -o 'RESULT|.*' <<<"$out" | sed 's/^RESULT|//')
if [ -z "$results" ]; then echo "$out"; exit 2; fi
echo "$results" | sed "s/^/[$target] /"

fail=0
grep -q '^member_asks_about_owner|false' <<<"$results" || { echo "[$target] FAIL: a member can tell who the admin is"; fail=1; }
grep -q '^owner_is_admin_for_self|true' <<<"$results" || { echo "[$target] FAIL: the owner lost admin rights"; fail=1; }
grep -q '^owner_sees_other_profiles|true' <<<"$results" || { echo "[$target] FAIL: owner-only access rules broke"; fail=1; }
[ $fail -eq 0 ] && echo "[$target] PASS: members can't probe roles, owner access still works"
exit $fail
