-- Every account created with a phone number and no email (public SMS signup)
-- automatically gets the lowest role: vendor. A vendor sees only the company
-- linked to their own account (see get_my_supplier_id), and nothing until
-- such a link exists. Admin/editor accounts are created with an email by the
-- admin API and are not affected. Higher roles are only ever given by an admin.

create or replace function public.assign_vendor_role_to_phone_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.phone is not null
     and new.phone <> ''
     and coalesce(new.email, '') = '' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'vendor')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.assign_vendor_role_to_phone_signup()
  from public, anon, authenticated;

drop trigger if exists on_auth_user_created_assign_vendor on auth.users;
create trigger on_auth_user_created_assign_vendor
  after insert on auth.users
  for each row
  execute function public.assign_vendor_role_to_phone_signup();
