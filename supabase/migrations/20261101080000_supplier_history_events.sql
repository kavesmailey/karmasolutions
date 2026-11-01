-- Full history per company.
--
-- supplier_change_log now holds three kinds of events:
--   'created' : the company was registered
--   'edit'    : a vendor edit (diff of what changed), written by update_my_supplier
--   'status'  : a status change by admin/editor, e.g. approve, reject,
--               needs_revision, inactive (with the reason)
-- 'created' and 'status' are written by triggers, so no code path can skip them.
-- A vendor's edit flips the status back to pending_review; that is already
-- covered by its 'edit' row, so the status trigger ignores vendor sessions.

alter table public.supplier_change_log
  add column event text not null default 'edit'
  check (event in ('created', 'edit', 'status'));

-- readable name of a user: e-mail, or the mobile number for phone accounts
create or replace function public.actor_label(p_uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           u.email,
           case when u.phone ~ '^98[0-9]{10}$' then '0' || substr(u.phone, 3) else u.phone end)
    from auth.users u
   where u.id = p_uid
$$;

revoke all on function public.actor_label(uuid) from public, anon, authenticated;

create or replace function public.log_supplier_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.supplier_change_log (supplier_id, actor_id, actor_email, event, changes, created_at)
  values (
    new.id,
    new.created_by,
    public.actor_label(new.created_by),
    'created',
    jsonb_build_object('status', new.status),
    new.created_at
  );
  return new;
end;
$$;

create trigger suppliers_log_created
  after insert on public.suppliers
  for each row execute function public.log_supplier_created();

create or replace function public.log_supplier_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  -- a vendor edit moves the company back to pending_review; that is
  -- recorded by the vendor's 'edit' row
  if public.get_my_role() = 'vendor' then
    return new;
  end if;

  insert into public.supplier_change_log (supplier_id, actor_id, actor_email, event, changes)
  values (
    new.id,
    auth.uid(),
    public.actor_label(auth.uid()),
    'status',
    jsonb_strip_nulls(jsonb_build_object(
      'from', old.status,
      'to', new.status,
      'reason', nullif(btrim(case when new.status = 'rejected'
                                  then new.rejection_reason
                                  else new.status_reason end), '')
    ))
  );
  return new;
end;
$$;

create trigger suppliers_log_status
  after update of status on public.suppliers
  for each row execute function public.log_supplier_status();

-- companies that already exist get their 'created' row too
insert into public.supplier_change_log (supplier_id, actor_id, actor_email, event, changes, created_at)
select s.id, s.created_by, public.actor_label(s.created_by), 'created',
       jsonb_build_object('status', s.status), s.created_at
  from public.suppliers s
 where not exists (
   select 1 from public.supplier_change_log l
    where l.supplier_id = s.id and l.event = 'created'
 );
