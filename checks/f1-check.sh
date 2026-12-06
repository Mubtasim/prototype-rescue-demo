#!/usr/bin/env bash
# F1 check: "the first person to sign up becomes the admin".
#
# Simulates a fresh deploy (no admin yet), signs up a stranger, and prints the roles they got.
# Everything runs inside one transaction that is ROLLED BACK at the end:
# no emails are sent, no users are left behind, the real owner keeps their admin role.
#
# Usage:  ./f1-check.sh before     (expect: FAIL, stranger gets admin)
#         ./f1-check.sh after      (expect: PASS, stranger gets only user)
set -euo pipefail
cd "$(dirname "$0")"
target=${1:?usage: f1-check.sh before|after}
envfile=../.env.$target
[ -f "$envfile" ] || { echo "missing $envfile"; exit 2; }

roles=$(docker run --rm -i --env-file "$envfile" postgres:17 sh -c 'psql "$DATABASE_URL" -Atq -v ON_ERROR_STOP=1' <<'SQL'
begin;
-- 1. Fresh deploy: nobody is admin yet.
delete from public.user_roles where role = 'admin';
-- 2. A stranger signs up (this is the row Supabase Auth inserts; it fires the signup trigger).
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated',
        'stranger@f1-check.example', '{"full_name":"Stranger"}', now(), now());
-- 3. Which roles did the stranger get?
select coalesce(string_agg(role::text, ',' order by role::text), '(none)')
from public.user_roles where user_id = '00000000-0000-0000-0000-0000000000f1';
rollback;
SQL
)

echo "[$target] roles given to a stranger who signs up first: $roles"
if [[ ",$roles," == *",admin,"* ]]; then
  echo "[$target] FAIL: the stranger became admin (F1 is open)"
  exit 1
fi
echo "[$target] PASS: the stranger is a normal member"
