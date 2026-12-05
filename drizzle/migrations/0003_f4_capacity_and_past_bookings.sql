-- F4: the owner could lower capacity below the current bookings, and members could delete
-- bookings for classes that already happened.
--
-- Before: a class with 5 bookings could be set to capacity 2 (the schedule then showed it as
-- full with "5 / 2 booked", and nobody knew who should come). A member could delete their
-- booking for a past class through the API, so attendance history was lost.
--
-- After: both are refused by the database with a clear message the app already shows.
-- Normal actions keep working: raising or lowering capacity down to the number booked, and
-- cancelling an upcoming booking. The owner (admin) can still correct past bookings, and
-- deleting a whole class or a member's account still removes their bookings.

-- 1. Capacity can't go below the number of people already booked.
--    book_class() locks the class row (FOR UPDATE) and this update locks it too, so a booking
--    and a capacity change can't slip past each other.
create or replace function public.guard_class_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare _booked int;
begin
  if new.capacity < old.capacity then
    select count(*) into _booked from public.bookings where class_id = new.id;
    if new.capacity < _booked then
      raise exception 'Capacity can''t be lower than the % people already booked', _booked
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.guard_class_capacity() from public, anon, authenticated;
create trigger classes_guard_capacity before update of capacity on public.classes
  for each row execute function public.guard_class_capacity();

-- 2. Members can cancel only before the class starts; past bookings are history.
--    Only requests from a signed-in non-admin are checked, so cascades (owner deletes a class,
--    an account is deleted by the server) still work.
create or replace function public.guard_past_booking_delete()
returns trigger language plpgsql security definer set search_path = public as $$
declare _start timestamptz;
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    select starts_at into _start from public.classes where id = old.class_id;
    if _start is not null and _start <= now() then
      raise exception 'This class has already started, so the booking can''t be cancelled'
        using errcode = 'check_violation';
    end if;
  end if;
  return old;
end $$;
revoke execute on function public.guard_past_booking_delete() from public, anon, authenticated;
create trigger bookings_guard_past_delete before delete on public.bookings
  for each row execute function public.guard_past_booking_delete();
