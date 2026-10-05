alter table public.suppliers add column rejection_reason text;

alter table public.suppliers
  add constraint suppliers_rejection_reason_required
  check (status <> 'rejected' or nullif(btrim(rejection_reason), '') is not null);

create or replace function public.suppliers_set_initial_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := case when public.get_my_role() = 'admin' then 'published' else 'pending_review' end;
  new.rejection_reason := null;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;

create trigger suppliers_set_initial_status
before insert on public.suppliers
for each row execute function public.suppliers_set_initial_status();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  type text not null check (type in ('submitted', 'approved', 'rejected')),
  actor_email text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_recipient_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid());

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

create or replace function public.notify_admins_of_new_supplier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator_email text;
begin
  if new.status <> 'pending_review' then
    return new;
  end if;

  select email into creator_email from auth.users where id = new.created_by;

  insert into public.notifications (recipient_id, supplier_id, type, actor_email)
  select user_id, new.id, 'submitted', creator_email
  from public.user_roles
  where role = 'admin';

  return new;
end;
$$;

create trigger suppliers_notify_admins
after insert on public.suppliers
for each row execute function public.notify_admins_of_new_supplier();

create or replace function public.notify_supplier_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending_review' and new.status in ('published', 'rejected') then
    update public.notifications
    set read_at = now()
    where supplier_id = new.id and type = 'submitted' and read_at is null;

    if new.created_by is not null then
      insert into public.notifications (recipient_id, supplier_id, type)
      values (
        new.created_by,
        new.id,
        case when new.status = 'published' then 'approved' else 'rejected' end
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger suppliers_notify_decision
after update of status on public.suppliers
for each row execute function public.notify_supplier_decision();

grant select, update on public.notifications to authenticated;
