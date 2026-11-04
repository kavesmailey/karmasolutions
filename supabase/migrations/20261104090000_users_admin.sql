-- Admin users page: show phone and company, and let an admin change a staff role.

drop function if exists public.list_users();

create function public.list_users()
returns table (
  id uuid,
  email text,
  phone text,
  role text,
  created_at timestamptz,
  company_name text,
  vendor_id text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  select u.id,
         u.email::text,
         case
           when u.phone like '98%' then '0' || substr(u.phone, 3)
           else u.phone
         end,
         r.role,
         u.created_at,
         s.name,
         s.vendor_id
  from auth.users u
  left join public.user_roles r on r.user_id = u.id
  left join public.supplier_logins sl on sl.auth_user_id = u.id
  left join public.suppliers s on s.id = sl.supplier_id
  order by u.created_at desc;
end;
$$;

revoke all on function public.list_users() from public, anon;
grant execute on function public.list_users() to authenticated;

-- Changes the role of a staff account. Vendor accounts are tied to their company and cannot be changed here.
create function public.set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_role text;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('admin', 'editor', 'viewer') then
    raise exception 'invalid role' using errcode = 'P0020';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'cannot change own role' using errcode = 'P0021';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user not found' using errcode = 'P0022';
  end if;

  select role into old_role from public.user_roles where user_id = p_user_id;
  if old_role = 'vendor' then
    raise exception 'vendor role cannot be changed' using errcode = 'P0023';
  end if;

  if old_role is null then
    insert into public.user_roles (user_id, role) values (p_user_id, p_role);
  else
    update public.user_roles set role = p_role where user_id = p_user_id;
  end if;
end;
$$;

revoke all on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;
