-- Change log: what exactly a vendor changed.
--
-- Every real edit made through update_my_supplier writes one row with the
-- difference between the state before and after:
--   {"fields":  [{"field": "description", "before": "", "after": "..."}],
--    "added":   {"locations": [...], "contacts": [...], "offerings": [...]},
--    "removed": {"locations": [...], "contacts": [...], "offerings": [...]}}
-- Only admin and editor can read it; nobody can write to it through the API.

create table public.supplier_change_log (
  id          uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  actor_id    uuid references auth.users(id) on delete set null,
  actor_email text,
  changes     jsonb not null,
  created_at  timestamptz not null default now()
);

create index supplier_change_log_supplier_idx
  on public.supplier_change_log (supplier_id, created_at desc);

alter table public.supplier_change_log enable row level security;

create policy supplier_change_log_select_staff
  on public.supplier_change_log
  for select
  to authenticated
  using (public.get_my_role() in ('admin', 'editor'));

revoke insert, update, delete on public.supplier_change_log from anon, authenticated;
revoke all on public.supplier_change_log from anon;

-- readable picture of everything a vendor can change
create or replace function public.supplier_state(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'description', coalesce(s.description, ''),
    'email', coalesce(s.email, ''),
    'website', coalesce(s.website, ''),
    'registration_number', coalesce(s.registration_number, ''),
    'registration_year', coalesce(s.registration_year::text, ''),
    'activity_types', to_jsonb(array(select unnest(s.activity_types) order by 1)),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', l.kind,
               'address', coalesce(l.address, ''),
               'phone', coalesce(l.phone, '')))
        from public.supplier_locations l
       where l.supplier_id = p_id), '[]'::jsonb),
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'role', c.role,
               'full_name', c.full_name,
               'phone', coalesce(c.phone, '')))
        from public.supplier_contacts c
       where c.supplier_id = p_id), '[]'::jsonb),
    'offerings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'category', coalesce(cat.name, ''),
               'brand_fa', coalesce(b.name_fa, ''),
               'brand_en', coalesce(b.name_en, '')))
        from public.supplier_offerings o
        left join public.categories cat on cat.id = o.category_id
        left join public.brands b on b.id = o.brand_id
       where o.supplier_id = p_id), '[]'::jsonb)
  )
  from public.suppliers s
  where s.id = p_id
$$;

revoke all on function public.supplier_state(uuid) from public, anon, authenticated;

create or replace function public.supplier_state_diff(p_before jsonb, p_after jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
               'field', k, 'before', p_before->k, 'after', p_after->k))
        from unnest(array[
          'description', 'email', 'website',
          'registration_number', 'registration_year', 'activity_types'
        ]) as k
       where p_before->k is distinct from p_after->k
    ), '[]'::jsonb),
    'added', coalesce((
      select jsonb_object_agg(q.k, q.a)
        from (
          select k,
                 (select jsonb_agg(x)
                    from jsonb_array_elements(p_after->k) x
                   where x not in (select jsonb_array_elements(p_before->k))) as a
            from unnest(array['locations', 'contacts', 'offerings']) as k
        ) q
       where q.a is not null
    ), '{}'::jsonb),
    'removed', coalesce((
      select jsonb_object_agg(q.k, q.a)
        from (
          select k,
                 (select jsonb_agg(x)
                    from jsonb_array_elements(p_before->k) x
                   where x not in (select jsonb_array_elements(p_after->k))) as a
            from unnest(array['locations', 'contacts', 'offerings']) as k
        ) q
       where q.a is not null
    ), '{}'::jsonb)
  )
$$;

revoke all on function public.supplier_state_diff(jsonb, jsonb) from public, anon, authenticated;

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
  v_state_before jsonb;
  v_actor  text;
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

  select coalesce(
           u.email,
           case when u.phone ~ '^98[0-9]{10}$' then '0' || substr(u.phone, 3) else u.phone end)
    into v_actor
    from auth.users u
   where u.id = v_uid;

  v_before := public.supplier_snapshot(v_id);
  v_state_before := public.supplier_state(v_id);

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

  insert into public.supplier_change_log (supplier_id, actor_id, actor_email, changes)
  values (
    v_id,
    v_uid,
    v_actor,
    public.supplier_state_diff(v_state_before, public.supplier_state(v_id))
  );

  perform public.notify_admins_of_change(v_id, v_actor);
end;
$$;

revoke all on function public.update_my_supplier(jsonb, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.update_my_supplier(jsonb, jsonb, jsonb, jsonb)
  to authenticated;
