-- Notices for documents.
--  * a vendor uploads  -> admins and editors ('document_submitted', one unread per company)
--  * nothing pending   -> those notices are marked read
--  * approve / reject  -> the company's login user

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array[
    'submitted', 'approved', 'rejected', 'updated', 'needs_revision', 'inactive',
    'document_submitted', 'document_approved', 'document_rejected'
  ]));

create function public.notify_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supplier uuid;
begin
  v_supplier := case when tg_op = 'DELETE' then old.supplier_id else new.supplier_id end;

  if tg_op = 'INSERT' then
    if public.get_my_role() = 'vendor' then
      insert into public.notifications (recipient_id, supplier_id, type)
      select r.user_id, v_supplier, 'document_submitted'
        from public.user_roles r
       where r.role in ('admin', 'editor')
         and not exists (
           select 1 from public.notifications n
            where n.recipient_id = r.user_id and n.supplier_id = v_supplier
              and n.type = 'document_submitted' and n.read_at is null
         );
    end if;
    return null;
  end if;

  -- the company itself may be going away (cascade delete)
  if not exists (select 1 from public.suppliers s where s.id = v_supplier) then
    return null;
  end if;

  if not exists (
    select 1 from public.supplier_documents d
     where d.supplier_id = v_supplier and d.status = 'pending'
  ) then
    update public.notifications set read_at = now()
     where supplier_id = v_supplier and type = 'document_submitted' and read_at is null;
  end if;

  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
      insert into public.notifications (recipient_id, supplier_id, type)
      select l.auth_user_id, v_supplier, 'document_' || new.status
        from public.supplier_logins l
       where l.supplier_id = v_supplier and l.auth_user_id is not null
         and not exists (
           select 1 from public.notifications n
            where n.recipient_id = l.auth_user_id and n.supplier_id = v_supplier
              and n.type = 'document_' || new.status and n.read_at is null
         );
    end if;
  end if;

  return null;
end;
$$;

create trigger supplier_documents_notify
  after insert or update or delete on public.supplier_documents
  for each row execute function public.notify_document_change();
