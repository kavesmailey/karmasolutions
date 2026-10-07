create or replace function public.list_users()
returns table (id uuid, email text, role text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  select u.id, u.email::text, r.role, u.created_at
  from auth.users u
  left join public.user_roles r on r.user_id = u.id
  order by u.created_at desc;
end;
$$;

revoke all on function public.list_users() from public, anon;
grant execute on function public.list_users() to authenticated;
