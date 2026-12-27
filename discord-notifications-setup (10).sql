-- LA MUERTE: безопасная отправка уведомлений в Discord через Edge Function.
-- Выполнить один раз в Supabase -> SQL Editor перед публикацией Edge Function.

create table if not exists public.discord_notification_log (
  event_key text primary key,
  event_type text not null,
  record_id uuid not null,
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'failed')),
  attempts integer not null default 1,
  http_status integer,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists discord_notification_log_created_at_idx
  on public.discord_notification_log (created_at desc);

alter table public.discord_notification_log enable row level security;
revoke all on public.discord_notification_log from public, anon, authenticated;
grant select, insert, update on public.discord_notification_log to service_role;

create or replace function public.claim_discord_notification(
  p_event_key text,
  p_event_type text,
  p_record_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_key text;
begin
  if p_event_key is null or length(p_event_key) < 8 or length(p_event_key) > 240 then
    raise exception 'Invalid Discord event key';
  end if;

  insert into public.discord_notification_log (
    event_key, event_type, record_id, status, attempts, created_at, updated_at
  )
  values (
    p_event_key, p_event_type, p_record_id, 'sending', 1, now(), now()
  )
  on conflict (event_key) do update
    set status = 'sending',
        attempts = public.discord_notification_log.attempts + 1,
        updated_at = now(),
        http_status = null,
        last_error = null
    where public.discord_notification_log.status = 'failed'
       or (
         public.discord_notification_log.status = 'sending'
         and public.discord_notification_log.updated_at < now() - interval '5 minutes'
       )
  returning event_key into claimed_key;

  return claimed_key is not null;
end;
$$;

create or replace function public.finish_discord_notification(
  p_event_key text,
  p_status text,
  p_http_status integer default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('sent', 'failed') then
    raise exception 'Invalid Discord notification status';
  end if;

  update public.discord_notification_log
  set status = p_status,
      http_status = p_http_status,
      last_error = case when p_error is null then null else left(p_error, 2000) end,
      updated_at = now(),
      sent_at = case when p_status = 'sent' then now() else null end
  where event_key = p_event_key;
end;
$$;

revoke all on function public.claim_discord_notification(text, text, uuid) from public, anon, authenticated;
revoke all on function public.finish_discord_notification(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.claim_discord_notification(text, text, uuid) to service_role;
grant execute on function public.finish_discord_notification(text, text, integer, text) to service_role;

-- Публичная анкета задаёт случайный UUID на клиенте, чтобы вызвать Edge Function
-- без выдачи анонимным посетителям права читать таблицу family_applications.
grant insert (id) on public.family_applications to anon, authenticated;

-- Для заявки на контракт клиент также задаёт UUID до INSERT, чтобы не требовать
-- дополнительного SELECT-доступа к чужим/своим заявкам только ради id.
grant insert (id) on public.payout_requests to authenticated;
