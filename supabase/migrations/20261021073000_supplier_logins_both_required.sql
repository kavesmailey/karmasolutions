-- A login row must have both the mobile and the email.
-- Fails (and changes nothing) if a row with an empty value exists.

alter table public.supplier_logins
  alter column login_phone set not null,
  alter column login_email set not null,
  drop constraint supplier_logins_has_identifier;
