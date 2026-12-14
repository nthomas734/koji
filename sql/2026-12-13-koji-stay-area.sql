-- koji_stays.area: a short neighbourhood name ("Lancaster Gate", "Ebisu").
-- The second line on a stays-strip tile when a trip sleeps in the same place
-- twice and every stay there has one (src/components/Stays.tsx,
-- stayQualifier). Added live 2026-12-13; filled for moms-70th London (37, 38)
-- and japan-2026 Tokyo (12, 17, 19). Null = none.
alter table public.koji_stays add column if not exists area text;
