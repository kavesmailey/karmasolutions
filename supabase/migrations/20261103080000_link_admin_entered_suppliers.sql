-- A supplier entered by an admin (supplier_logins row without auth_user_id)
-- is linked to the vendor account that owns the login phone:
--   * when that person signs up later (auth.users insert), and
--   * when the login row is created or its phone changes while the vendor
--     account already exists.
-- Only accounts with the 'vendor' role are linked, and an account is never
-- linked to a second company.

-- 1) link on login-row insert / phone change
create or replace function public.link_login_to_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

revoke all on function public.link_login_to_auth_user()
  from public, anon, authenticated;

create trigger supplier_logins_link_auth_user
  before insert or update of login_phone on public.supplier_logins
  for each row execute function public.link_login_to_auth_user();

-- 2) link when the vendor signs up after the admin entered the company
create or replace function public.assign_vendor_role_to_phone_signup()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.phone is not null
     and new.phone <> ''
     and coalesce(new.email, '') = '' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'vendor')
    on conflict (user_id) do nothing;

    if new.phone ~ '^98[0-9]{10}$' then
      update public.supplier_logins
         set auth_user_id = new.id
       where auth_user_id is null
         and login_phone = '0' || substr(new.phone, 3)
         and not exists (
           select 1 from public.supplier_logins l where l.auth_user_id = new.id
         );
    end if;
  end if;
  return new;
end;
$$;

-- 3) one-time backfill for login rows that already exist
update public.supplier_logins l
   set auth_user_id = u.id
  from auth.users u
  join public.user_roles r on r.user_id = u.id and r.role = 'vendor'
 where l.auth_user_id is null
   and u.phone = '98' || substr(l.login_phone, 2)
   and not exists (
     select 1 from public.supplier_logins x where x.auth_user_id = u.id
   );
