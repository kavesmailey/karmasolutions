-- Changing a supplier's login phone must move access to the new owner.
-- Before this, the old account stayed linked (auth_user_id was never cleared).

create or replace function public.link_login_to_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- a different phone means the current link is no longer valid
  if tg_op = 'UPDATE' and new.login_phone is distinct from old.login_phone then
    new.auth_user_id := null;
  end if;

  if new.auth_user_id is null then
    select u.id into new.auth_user_id
    from auth.users u
    join public.user_roles r on r.user_id = u.id and r.role = 'vendor'
    where u.phone = '98' || substr(new.login_phone, 2)
      and not exists (
        select 1 from public.supplier_logins l where l.auth_user_id = u.id
      )
    limit 1;
  end if;
  return new;
end;
$$;

-- The creator is only a fallback recipient when it is staff. A vendor creator
-- who lost access must not receive decisions (or their SMS) any more.
create or replace function public.notify_supplier_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient uuid;
  v_type text;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  v_recipient := coalesce(
    (select l.auth_user_id
       from public.supplier_logins l
      where l.supplier_id = new.id and l.auth_user_id is not null
      limit 1),
    (select new.created_by
      where not exists (
        select 1 from public.user_roles r
         where r.user_id = new.created_by and r.role = 'vendor'
      ))
  );

  if old.status = 'pending_review' and new.status in ('published', 'rejected') then
    update public.notifications
       set read_at = now()
     where supplier_id = new.id
       and type in ('submitted', 'updated')
       and read_at is null;
    v_type := case when new.status = 'published' then 'approved' else 'rejected' end;
  elsif new.status in ('needs_revision', 'inactive') then
    v_type := new.status;
  elsif new.status = 'published' and old.status in ('needs_revision', 'inactive') then
    v_type := 'approved';
  end if;

  if v_type is not null and v_recipient is not null then
    insert into public.notifications (recipient_id, supplier_id, type)
    values (v_recipient, new.id, v_type);
  end if;

  return new;
end;
$$;
