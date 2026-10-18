-- Human-readable, unique, immutable vendor id: VND + 6 digits.

create sequence public.vendor_id_seq;

alter table public.suppliers add column vendor_id text;

do $$
declare r record;
begin
  for r in select id from public.suppliers order by created_at, id loop
    update public.suppliers
    set vendor_id = 'VND' || lpad(nextval('public.vendor_id_seq')::text, 6, '0')
    where id = r.id;
  end loop;
end $$;

alter table public.suppliers alter column vendor_id set not null;
alter table public.suppliers add constraint suppliers_vendor_id_key unique (vendor_id);

create function public.set_vendor_id()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  new.vendor_id := 'VND' || lpad(nextval('public.vendor_id_seq')::text, 6, '0');
  return new;
end;
$$;

create trigger suppliers_set_vendor_id_trigger
  before insert on public.suppliers
  for each row execute function public.set_vendor_id();

create function public.lock_vendor_id()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.vendor_id is distinct from old.vendor_id then
    raise exception 'vendor_id cannot be changed';
  end if;
  return new;
end;
$$;

create trigger suppliers_lock_vendor_id_trigger
  before update on public.suppliers
  for each row execute function public.lock_vendor_id();
