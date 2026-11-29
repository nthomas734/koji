-- Stay photos are stored uncropped and the frame crops them (16:9 on phones,
-- 21:9 from 600px). photo_focus says which part to keep, as a CSS
-- object-position: '50% 30%' = keep the point 50% across and 30% down inside
-- every frame. Null keeps the centre. See StayHeading in src/components/Stays.tsx.
alter table koji_stays
  add column if not exists photo_focus text;

alter table koji_stays
  drop constraint if exists koji_stays_photo_focus_check;
alter table koji_stays
  add constraint koji_stays_photo_focus_check
  check (photo_focus is null or photo_focus ~ '^[0-9]{1,3}(\.[0-9]+)?% [0-9]{1,3}(\.[0-9]+)?%$');
