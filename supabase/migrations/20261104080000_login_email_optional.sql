-- Vendors sign up with their phone; the login email is no longer required.
-- The format check and the unique index (lower(login_email)) still apply to
-- any email that is given; several rows without an email are allowed.
alter table public.supplier_logins
  alter column login_email drop not null;
