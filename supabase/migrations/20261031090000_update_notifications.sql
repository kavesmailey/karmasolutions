-- In-app notice for admins when a company changes.
--
-- New notification type 'updated'. A new notice is created for every admin
-- only if that admin has no unread 'submitted' or 'updated' notice for the
-- same company (so repeated edits while the company waits for review give
-- exactly one notice). When an admin decides (approve/reject) both kinds
-- are marked as read.

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['submitted', 'approved', 'rejected', 'updated']));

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
    where supplier_id = new.id
      and type in ('submitted', 'updated')
      and read_at is null;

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

-- internal helper: not callable through the API
create or replace function public.notify_admins_of_change(
  p_supplier_id uuid,
  p_actor text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, supplier_id, type, actor_email)
  select r.user_id, p_supplier_id, 'updated', p_actor
  from public.user_roles r
  where r.role = 'admin'
    and not exists (
      select 1
      from public.notifications n
      where n.recipient_id = r.user_id
        and n.supplier_id = p_supplier_id
        and n.type in ('submitted', 'updated')
        and n.read_at is null
    );
$$;

revoke all on function public.notify_admins_of_change(uuid, text)
  from public, anon, authenticated;

create or replace function public.update_my_supplier(
  p_supplier  jsonb default '{}'::jsonb,
  p_locations jsonb default '[]'::jsonb,
  p_contacts  jsonb default '[]'::jsonb,
  p_offerings jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_id     uuid;
  v_status text;
  v_before text;
begin
  if v_uid is null or public.get_my_role() is distinct from 'vendor' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  v_id := public.get_my_supplier_id();
  if v_id is null then
    raise exception 'not_registered' using errcode = 'P0009';
  end if;

  select status into v_status from public.suppliers where id = v_id for update;
  if v_status = 'inactive' then
    raise exception 'company_inactive' using errcode = 'P0010';
  end if;

  p_supplier  := coalesce(p_supplier,  '{}'::jsonb);
  p_locations := coalesce(p_locations, '[]'::jsonb);
  p_contacts  := coalesce(p_contacts,  '[]'::jsonb);
  p_offerings := coalesce(p_offerings, '[]'::jsonb);

  if jsonb_array_length(p_offerings) = 0 then
    raise exception 'offerings_required' using errcode = 'P0014';
  end if;
  if jsonb_array_length(p_offerings) > 30 then
    raise exception 'too_many_offerings' using errcode = 'P0007';
  end if;
  if (select count(*)
        from jsonb_array_elements(p_offerings) as x
       where nullif(x->>'brand_id', '') is null) > 10 then
    raise exception 'too_many_new_brands' using errcode = 'P0008';
  end if;
  if jsonb_array_length(p_locations) > 20 then
    raise exception 'too_many_locations' using errcode = 'P0012';
  end if;
  if jsonb_array_length(p_contacts) > 50 then
    raise exception 'too_many_contacts' using errcode = 'P0013';
  end if;

  v_before := public.supplier_snapshot(v_id);

  -- fill-only-if-empty; name and national_id are never touched
  update public.suppliers s set
    description = case when nullif(btrim(s.description), '') is null
                       then nullif(btrim(p_supplier->>'description'), '')
                       else s.description end,
    email = case when nullif(btrim(s.email), '') is null
                 then nullif(btrim(p_supplier->>'email'), '')
                 else s.email end,
    website = case when nullif(btrim(s.website), '') is null
                   then nullif(btrim(p_supplier->>'website'), '')
                   else s.website end,
    registration_number = case when nullif(btrim(s.registration_number), '') is null
                               then nullif(btrim(p_supplier->>'registration_number'), '')
                               else s.registration_number end,
    registration_year = case when s.registration_year is null
                             then nullif(btrim(p_supplier->>'registration_year'), '')::smallint
                             else s.registration_year end,
    activity_types = case when coalesce(cardinality(s.activity_types), 0) = 0
                          then array(select jsonb_array_elements_text(coalesce(p_supplier->'activity_types', '[]'::jsonb)))
                          else s.activity_types end
  where s.id = v_id;

  delete from public.supplier_locations where supplier_id = v_id;
  insert into public.supplier_locations (supplier_id, kind, address, phone)
  select v_id, x->>'kind', nullif(btrim(x->>'address'), ''), nullif(btrim(x->>'phone'), '')
  from jsonb_array_elements(p_locations) as x;

  delete from public.supplier_contacts where supplier_id = v_id;
  insert into public.supplier_contacts (supplier_id, role, full_name, phone)
  select v_id, x->>'role', btrim(x->>'full_name'), nullif(btrim(x->>'phone'), '')
  from jsonb_array_elements(p_contacts) as x;

  delete from public.supplier_offerings where supplier_id = v_id;
  insert into public.supplier_offerings (supplier_id, brand_id, category_id)
  select
    v_id,
    coalesce(
      nullif(x->>'brand_id', '')::uuid,
      public.resolve_or_create_brand(x->>'brand_name_fa', x->>'brand_name_en')
    ),
    (x->>'category_id')::uuid
  from jsonb_array_elements(p_offerings) as x
  on conflict do nothing;

  if public.supplier_snapshot(v_id) = v_before then
    -- nothing really changed: undo everything, status untouched
    raise exception 'no_changes' using errcode = 'P0011';
  end if;

  update public.suppliers
     set status = 'pending_review', rejection_reason = null, status_reason = null
   where id = v_id
     and status in ('published', 'rejected', 'needs_revision');

  perform public.notify_admins_of_change(
    v_id,
    (select coalesce(
              u.email,
              case when u.phone ~ '^98[0-9]{10}$' then '0' || substr(u.phone, 3) else u.phone end)
       from auth.users u
      where u.id = v_uid)
  );
end;
$$;

revoke all on function public.update_my_supplier(jsonb, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.update_my_supplier(jsonb, jsonb, jsonb, jsonb)
  to authenticated;
