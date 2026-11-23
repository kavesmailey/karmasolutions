-- State for the admin SMS alert. Only the database owner (the server script) can use it.

create table public.admin_sms_state (
  id int primary key default 1 check (id = 1),
  last_sent_at timestamptz not null default 'epoch'
);
insert into public.admin_sms_state default values;
alter table public.admin_sms_state enable row level security;

-- Returns the number of suppliers waiting for review when an SMS is due, otherwise 0.
-- Due means: something new was submitted or updated since the last SMS, and the last SMS is older than the interval.
create function public.admin_sms_due(p_min_interval interval default '2 hours')
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending int;
  v_last timestamptz;
begin
  select count(*) into v_pending from public.suppliers where status = 'pending_review';
  if v_pending = 0 then
    return 0;
  end if;

  select last_sent_at into v_last from public.admin_sms_state where id = 1;
  if v_last > now() - p_min_interval then
    return 0;
  end if;

  if not exists (
    select 1 from public.notifications
    where type in ('submitted', 'updated') and created_at > v_last
  ) then
    return 0;
  end if;

  return v_pending;
end;
$$;

create function public.admin_sms_mark_sent()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.admin_sms_state set last_sent_at = now() where id = 1;
$$;

revoke all on function public.admin_sms_due(interval) from public, anon, authenticated;
revoke all on function public.admin_sms_mark_sent() from public, anon, authenticated;
