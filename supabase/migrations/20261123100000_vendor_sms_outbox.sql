-- Queue of SMS messages to suppliers. Rows are added by triggers; the server script sends them.
-- Only the database owner (the server script) can read or change this table.

create table public.sms_outbox (
  id bigint generated always as identity primary key,
  phone text not null,
  kind text not null
    check (kind in ('received', 'approved', 'revision', 'rejected', 'inactive')),
  token text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text
);
create index sms_outbox_pending_idx on public.sms_outbox (id) where sent_at is null;

alter table public.sms_outbox enable row level security;
revoke all on public.sms_outbox from public, anon, authenticated;

-- Local mobile format: 989121234567 -> 09121234567
create function public.sms_local_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_phone like '98%' then '0' || substr(p_phone, 3)
    else p_phone
  end;
$$;

-- A supplier registered by a vendor gets a "received" message.
create function public.sms_enqueue_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
begin
  select u.phone into v_phone
  from auth.users u
  join public.user_roles r on r.user_id = u.id
  where u.id = new.created_by and r.role = 'vendor';

  if v_phone is not null and v_phone <> '' then
    insert into public.sms_outbox (phone, kind, token)
    values (public.sms_local_phone(v_phone), 'received', new.vendor_id);
  end if;

  return new;
end;
$$;

create trigger suppliers_sms_received
  after insert on public.suppliers
  for each row execute function public.sms_enqueue_received();

-- A decision notification for a vendor gets the matching message.
create function public.sms_enqueue_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_vendor_id text;
  v_kind text;
begin
  v_kind := case new.type
    when 'approved' then 'approved'
    when 'rejected' then 'rejected'
    when 'needs_revision' then 'revision'
    when 'inactive' then 'inactive'
  end;
  if v_kind is null then
    return new;
  end if;

  select u.phone into v_phone from auth.users u where u.id = new.recipient_id;
  select s.vendor_id into v_vendor_id from public.suppliers s where s.id = new.supplier_id;

  if v_phone is not null and v_phone <> '' and v_vendor_id is not null then
    insert into public.sms_outbox (phone, kind, token)
    values (public.sms_local_phone(v_phone), v_kind, v_vendor_id);
  end if;

  return new;
end;
$$;

create trigger notifications_sms_decision
  after insert on public.notifications
  for each row execute function public.sms_enqueue_decision();

-- The server script asks for the messages to send. Messages older than a day are never sent.
create function public.sms_outbox_next()
returns table (id bigint, phone text, kind text, token text)
language sql
security definer
set search_path = ''
as $$
  select o.id, o.phone, o.kind, o.token
  from public.sms_outbox o
  where o.sent_at is null
    and o.attempts < 3
    and o.created_at > now() - interval '1 day'
  order by o.id
  limit 20;
$$;

create function public.sms_outbox_done(p_id bigint, p_ok boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.sms_outbox
  set sent_at = case when p_ok then now() else sent_at end,
      attempts = attempts + 1,
      last_error = case when p_ok then null else left(p_error, 300) end
  where id = p_id;
$$;

revoke all on function public.sms_local_phone(text) from public, anon, authenticated;
revoke all on function public.sms_enqueue_received() from public, anon, authenticated;
revoke all on function public.sms_enqueue_decision() from public, anon, authenticated;
revoke all on function public.sms_outbox_next() from public, anon, authenticated;
revoke all on function public.sms_outbox_done(bigint, boolean, text) from public, anon, authenticated;
