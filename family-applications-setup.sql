-- La Muerte: заявки на вступление в семью
-- Выполнить целиком в Supabase Dashboard -> SQL Editor.

create table if not exists public.family_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),

  name_type text not null check (name_type in ('real', 'game')),
  real_name text,
  game_name text,

  character_age smallint not null check (character_age between 14 and 99),
  timezone text not null check (char_length(btrim(timezone)) between 1 and 80),
  previous_families text not null check (char_length(btrim(previous_families)) between 1 and 1500),
  motivation text not null check (char_length(btrim(motivation)) between 1 and 2500),
  plans text not null check (char_length(btrim(plans)) between 1 and 2500),
  discord text not null check (char_length(btrim(discord)) between 1 and 120),
  additional_info text check (additional_info is null or char_length(additional_info) <= 2500),

  status text not null default 'pending'
    check (status in ('pending', 'reviewing', 'approved', 'rejected')),
  admin_comment text check (admin_comment is null or char_length(admin_comment) <= 3000),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_name text,

  constraint family_applications_name_matches_type check (
    (name_type = 'real'
      and real_name is not null
      and char_length(btrim(real_name)) between 2 and 100
      and game_name is null)
    or
    (name_type = 'game'
      and game_name is not null
      and char_length(btrim(game_name)) between 2 and 100
      and real_name is null)
  )
);

-- Compatibility for installations where the table was created by an earlier draft.
alter table public.family_applications
  add column if not exists real_name text,
  add column if not exists game_name text;

create index if not exists family_applications_created_at_idx
  on public.family_applications (created_at desc);
create index if not exists family_applications_status_created_at_idx
  on public.family_applications (status, created_at desc);

create or replace function public.can_manage_family_applications()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('Администратор', 'Глава семьи', 'Заместитель главы')
  );
$$;

revoke all on function public.can_manage_family_applications() from public, anon;
grant execute on function public.can_manage_family_applications() to authenticated;

alter table public.family_applications enable row level security;

drop policy if exists "family_applications_public_submit" on public.family_applications;
create policy "family_applications_public_submit"
  on public.family_applications
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and admin_comment is null
  );

drop policy if exists "family_applications_management_read" on public.family_applications;
create policy "family_applications_management_read"
  on public.family_applications
  for select
  to authenticated
  using (public.can_manage_family_applications());

drop policy if exists "family_applications_management_update" on public.family_applications;
create policy "family_applications_management_update"
  on public.family_applications
  for update
  to authenticated
  using (public.can_manage_family_applications())
  with check (public.can_manage_family_applications());

-- Публичный клиент может только отправить новую анкету.
-- Руководство может читать анкеты и менять только поля рассмотрения.
revoke all on public.family_applications from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant insert (
  name_type, real_name, game_name, character_age, timezone,
  previous_families, motivation, plans, discord, additional_info
) on public.family_applications to anon, authenticated;
grant select on public.family_applications to authenticated;
grant update (
  status, admin_comment, reviewed_at, reviewed_by, reviewer_name
) on public.family_applications to authenticated;

-- Realtime нужен для мгновенного появления новой заявки в открытой панели управления.
do $$
begin
  alter publication supabase_realtime add table public.family_applications;
exception
  when duplicate_object then null;
  when undefined_object then
    raise notice 'Публикация supabase_realtime не найдена; заявки будут загружаться кнопкой «Обновить».';
end $$;
