-- F6: any signed-in member could ask "is user X an admin?" about anyone.
--
-- Before: has_role(user_id, role) is a security definer function that signed-in users may call
-- directly through the API (POST /rest/v1/rpc/has_role) with any user id. A member who learns
-- another account's id can find out whether it is the studio owner. Small leak, but the access
-- rules should not answer questions about other people. (Flagged by Lovable's advanced scan.)
--
-- After: it only answers about the caller. Every access rule already calls it as
-- has_role(auth.uid(), ...), so nothing else changes. Asking about someone else returns false.
-- Server-side calls with no signed-in user (auth.uid() is null: migrations, service role) still
-- get the real answer.

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id
      and role = _role
      and (auth.uid() is null or _user_id = auth.uid())
  )
$$;
