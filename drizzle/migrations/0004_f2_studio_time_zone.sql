-- F2: class times followed the viewer's phone, not the studio's clock.
--
-- Before: the app showed and read every time in the browser's own time zone, and the sample
-- schedule was written as 07:00 and 19:00 *UTC*. "Morning Flow, 7 am" showed as 13:00 on a
-- phone in Dhaka, and "Slow Yin, Saturday 7 pm" showed as 01:00 on Sunday, a day the studio
-- is closed. An owner adding a class from a laptop in another zone would also save the wrong
-- moment.
--
-- After: the studio has one time zone (VITE_STUDIO_TIME_ZONE in the app, default
-- Europe/Zurich). starts_at stays a timestamptz (one exact moment); the app shows, groups by
-- day, builds the week and reads the admin form on the studio's clock (src/lib/studio-time.ts).
-- This migration only repairs the sample classes, which were meant as studio time.
--
-- If you change the studio time zone, change it here too before running this file.

update public.classes
set starts_at = (starts_at at time zone 'UTC') at time zone 'Europe/Zurich'
where (name, instructor) in (('Morning Flow', 'Maya Chen'), ('Slow Yin', 'Daniel Ortiz'))
  and (starts_at at time zone 'UTC')::time in ('07:00', '19:00');

comment on column public.classes.starts_at is
  'The exact moment the class starts. Shown and entered in the studio time zone (VITE_STUDIO_TIME_ZONE).';
