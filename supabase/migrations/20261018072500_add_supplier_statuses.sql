-- Add statuses needs_revision and inactive, with a reason and a change date.

alter table public.suppliers
  add column status_reason text,
  add column status_changed_at timestamptz not null default now();

alter table public.suppliers drop constraint suppliers_status_check;
alter table public.suppliers add constraint suppliers_status_check
  check (status in ('draft', 'pending_review', 'published', 'rejected', 'needs_revision', 'inactive'));

alter table public.suppliers add constraint suppliers_status_reason_required
  check (status not in ('needs_revision', 'inactive') or nullif(btrim(status_reason), '') is not null);

create function public.set_status_changed_at()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger suppliers_set_status_changed_at_trigger
  before update on public.suppliers
  for each row execute function public.set_status_changed_at();
