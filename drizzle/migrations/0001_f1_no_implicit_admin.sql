-- F1: the first person to sign up became the studio admin.
--
-- Before: handle_new_user() gave the admin role to whoever signed up while no admin existed.
-- On a fresh deploy (or any time the admin row was deleted), a stranger who found the
-- link first owned the studio: they could edit the schedule and read every member's data.
--
-- After: signing up only ever creates a profile and the 'user' role.
-- Admin is granted on purpose, by the owner, with grant_admin(email). The app cannot call
-- it: only the database owner can (Supabase SQL editor or a migration), so no request from
-- the browser can make anyone admin.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.email, ''));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;

-- Setup step for a new deploy: the owner signs up in the app, then runs once in the SQL editor:
--   select public.grant_admin('owner@example.com');
create or replace function public.grant_admin(_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _uid uuid;
begin
  select id into _uid from auth.users where lower(email) = lower(trim(_email));
  if _uid is null then
    raise exception 'No account with email %. Sign up in the app first.', _email;
  end if;
  insert into public.user_roles (user_id, role) values (_uid, 'admin')
  on conflict (user_id, role) do nothing;
  return _uid;
end $$;
revoke execute on function public.grant_admin(text) from public, anon, authenticated;
