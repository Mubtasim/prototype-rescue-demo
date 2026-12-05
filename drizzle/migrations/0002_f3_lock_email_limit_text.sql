-- F3: members could fake their email, and text fields had no length limit.
--
-- Before: the "Own profile update" policy let a member update every column of their profile.
-- Through the API (the app has no profile screen), a member could set profiles.email to anything,
-- e.g. "owner-support@...", and the owner's member list showed it as their email.
-- Names and class texts had no limit: a 5,000-character name was accepted and broke layouts.
--
-- After:
--   * profiles.email is no longer writable by members. It always comes from the sign-in account
--     (auth.users) and follows it when the account email changes.
--   * Members can still change their own name (column-level grant), up to 100 characters.
--   * Length limits in the database, so no client can get around them.

-- 1. Members may update only their name. Column grants are checked before RLS, so an update
--    that touches email fails with "permission denied" even on their own row.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- 2. Keep profiles.email in step with the sign-in email.
create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
revoke execute on function public.sync_profile_email() from public, anon, authenticated;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_profile_email();

-- 3. Sign-up: trim the name the client sent and cap it at 100 characters, so a long name
--    does not make sign-up fail (the role logic is unchanged from 0001).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), 100), coalesce(new.email, ''));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;

-- 4. Length limits. Existing over-long names are cut first so the limit can be added.
update public.profiles set full_name = left(full_name, 100) where char_length(full_name) > 100;
alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) <= 100);
alter table public.classes
  add constraint classes_name_length check (char_length(name) between 1 and 100),
  add constraint classes_instructor_length check (char_length(instructor) between 1 and 100),
  add constraint classes_description_length check (char_length(description) <= 2000);
