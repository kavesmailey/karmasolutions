-- Admin edits are logged too.
--
-- * new event kind 'admin_edit'
-- * the state/diff now also covers name, national id and the login phone/email
--   (a vendor can never change those, so vendor edits are unaffected)
-- * update_supplier_with_details (admin only) runs as the owner now, so it
--   can write the log; the admin check in its first statement is unchanged.
--   An admin save that changes nothing writes no row.

alter table public.supplier_change_log drop constraint supplier_change_log_event_check;
alter table public.supplier_change_log add constraint supplier_change_log_event_check
  check (event in ('created', 'edit', 'admin_edit', 'status'));

create or replace function public.supplier_state(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', coalesce(s.name, ''),
    'national_id', coalesce(s.national_id, ''),
    'login_phone', coalesce((select l.login_phone from public.supplier_logins l where l.supplier_id = p_id limit 1), ''),
    'login_email', coalesce((select l.login_email from public.supplier_logins l where l.supplier_id = p_id limit 1), ''),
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
          'name', 'national_id', 'login_phone', 'login_email',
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

create or replace function public.update_supplier_with_details(
  p_id uuid,
  p_supplier jsonb,
  p_locations jsonb default '[]'::jsonb,
  p_contacts jsonb default '[]'::jsonb,
  p_offerings jsonb default '[]'::jsonb,
  p_login jsonb default null::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state_before jsonb;
  v_diff jsonb;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'only admin can edit suppliers' using errcode = '42501';
  end if;

  v_state_before := public.supplier_state(p_id);

  update public.suppliers set
    name = btrim(p_supplier->>'name'),
    description = nullif(btrim(p_supplier->>'description'), ''),
    email = nullif(btrim(p_supplier->>'email'), ''),
    website = nullif(btrim(p_supplier->>'website'), ''),
    activity_types = array(select jsonb_array_elements_text(coalesce(p_supplier->'activity_types', '[]'::jsonb))),
    registration_number = nullif(btrim(p_supplier->>'registration_number'), ''),
    registration_year = nullif(btrim(p_supplier->>'registration_year'), '')::smallint,
    national_id = nullif(btrim(p_supplier->>'national_id'), '')
  where id = p_id;

  if not found then
    raise exception 'supplier not found' using errcode = 'P0002';
  end if;

  delete from public.supplier_locations where supplier_id = p_id;
  insert into public.supplier_locations (supplier_id, kind, address, phone, created_at)
  select p_id, x->>'kind', nullif(btrim(x->>'address'), ''), nullif(btrim(x->>'phone'), ''),
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_locations, '[]'::jsonb)) with ordinality as t(x, n);

  delete from public.supplier_contacts where supplier_id = p_id;
  insert into public.supplier_contacts (supplier_id, role, full_name, phone, created_at)
  select p_id, x->>'role', btrim(x->>'full_name'), nullif(btrim(x->>'phone'), ''),
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb)) with ordinality as t(x, n);

  delete from public.supplier_offerings where supplier_id = p_id;
  insert into public.supplier_offerings (supplier_id, brand_id, category_id, created_at)
  select p_id, (x->>'brand_id')::uuid, (x->>'category_id')::uuid,
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_offerings, '[]'::jsonb)) with ordinality as t(x, n);

  if p_login is not null and p_login <> '{}'::jsonb then
    insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (
      p_id,
      nullif(btrim(p_login->>'phone'), ''),
      nullif(btrim(p_login->>'email'), '')
    )
    on conflict (supplier_id) do update
      set login_phone = excluded.login_phone,
          login_email = excluded.login_email;
  end if;

  v_diff := public.supplier_state_diff(v_state_before, public.supplier_state(p_id));

  if v_diff->'fields' <> '[]'::jsonb
     or v_diff->'added' <> '{}'::jsonb
     or v_diff->'removed' <> '{}'::jsonb then
    insert into public.supplier_change_log (supplier_id, actor_id, actor_email, event, changes)
    values (p_id, auth.uid(), public.actor_label(auth.uid()), 'admin_edit', v_diff);
  end if;
end;
$$;

revoke all on function public.update_supplier_with_details(uuid, jsonb, jsonb, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.update_supplier_with_details(uuid, jsonb, jsonb, jsonb, jsonb, jsonb)
  to authenticated;
