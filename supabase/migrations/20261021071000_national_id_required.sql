-- National id is mandatory for every supplier.
-- Fails (and changes nothing) if any supplier still has no national id.

alter table public.suppliers alter column national_id set not null;
