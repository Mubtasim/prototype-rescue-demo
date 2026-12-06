create type public.app_role as enum ('admin','user');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  instructor text not null,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  capacity integer not null default 12 check (capacity > 0),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index classes_starts_at_idx on public.classes (starts_at);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (class_id, user_id)
);
create index bookings_user_id_idx on public.bookings (user_id);

grant select, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update, delete on public.classes to authenticated;
grant select, delete on public.bookings to authenticated;
grant all on public.profiles, public.user_roles, public.classes, public.bookings to service_role;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.classes enable row level security;
alter table public.bookings enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Own or admin read profiles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Own profile update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Read own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Members read classes" on public.classes for select to authenticated using (true);
create policy "Admin insert classes" on public.classes for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admin update classes" on public.classes for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admin delete classes" on public.classes for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Own or admin read bookings" on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Own or admin delete bookings" on public.bookings for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.email, ''));
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.class_schedule(_from timestamptz, _to timestamptz)
returns table (id uuid, name text, instructor text, starts_at timestamptz, duration_minutes int,
  capacity int, description text, booked_count int, is_booked boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.instructor, c.starts_at, c.duration_minutes, c.capacity, c.description,
    (select count(*)::int from public.bookings b where b.class_id = c.id),
    exists (select 1 from public.bookings b where b.class_id = c.id and b.user_id = auth.uid())
  from public.classes c
  where c.starts_at >= _from and c.starts_at < _to
  order by c.starts_at
$$;
revoke execute on function public.class_schedule(timestamptz, timestamptz) from public, anon;
grant execute on function public.class_schedule(timestamptz, timestamptz) to authenticated;

create or replace function public.book_class(_class_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _cap int; _start timestamptz; _count int; _id uuid;
begin
  if _uid is null then raise exception 'Please sign in'; end if;
  select capacity, starts_at into _cap, _start from public.classes where id = _class_id for update;
  if not found then raise exception 'Class not found'; end if;
  if _start <= now() then raise exception 'This class has already started'; end if;
  if exists (select 1 from public.bookings where class_id = _class_id and user_id = _uid) then
    raise exception 'You already booked this class'; end if;
  select count(*) into _count from public.bookings where class_id = _class_id;
  if _count >= _cap then raise exception 'This class is full'; end if;
  insert into public.bookings (class_id, user_id) values (_class_id, _uid) returning id into _id;
  return _id;
end $$;
revoke execute on function public.book_class(uuid) from public, anon;
grant execute on function public.book_class(uuid) to authenticated;

insert into public.classes (name, instructor, starts_at, duration_minutes, capacity, description)
select v.name, v.instructor, date_trunc('week', now()) + (d || ' days')::interval + v.t, v.dur, v.cap, v.descr
from generate_series(0, 13) d
cross join (values
  ('Morning Flow', 'Maya Chen', interval '7 hours', 60, 14, 'A gentle vinyasa to wake up body and breath.'),
  ('Slow Yin', 'Daniel Ortiz', interval '19 hours', 75, 12, 'Long, quiet holds to release deep tension.')
) as v(name, instructor, t, dur, cap, descr)
where extract(isodow from date_trunc('week', now()) + (d || ' days')::interval) <> 7;