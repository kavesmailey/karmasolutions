-- Notices for the vendor about every admin decision.
--
--  * new types 'needs_revision' and 'inactive' (the reason is read from the
--    company's status_reason)
--  * going back to published from needs_revision / inactive -> 'approved'
--  * the recipient is the company's login user (supplier_logins.auth_user_id)
--    and only falls back to created_by. Before this, a company created by an
--    admin sent its decisions to that admin instead of the vendor.

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array[
    'submitted', 'approved', 'rejected', 'updated', 'needs_revision', 'inactive'
  ]));

create or replace function public.notify_supplier_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient uuid;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  v_recipient := coalesce(
    (select l.auth_user_id
       from public.supplier_logins l
      where l.supplier_id = new.id and l.auth_user_id is not null
      limit 1),
    new.created_by
  );

  if old.status = 'pending_review' and new.status in ('published', 'rejected') then
    update public.notifications
       set read_at = now()
     where supplier_id = new.id
       and type in ('submitted', 'updated')
       and read_at is null;

    if v_recipient is not null then
      insert into public.notifications (recipient_id, supplier_id, type)
      values (
        v_recipient,
        new.id,
        case when new.status = 'published' then 'approved' else 'rejected' end
      );
    end if;

  elsif new.status in ('needs_revision', 'inactive') then
    if v_recipient is not null then
      insert into public.notifications (recipient_id, supplier_id, type)
      values (v_recipient, new.id, new.status);
    end if;

  elsif new.status = 'published' and old.status in ('needs_revision', 'inactive') then
    if v_recipient is not null then
      insert into public.notifications (recipient_id, supplier_id, type)
      values (v_recipient, new.id, 'approved');
    end if;
  end if;

  return new;
end;
$$;
