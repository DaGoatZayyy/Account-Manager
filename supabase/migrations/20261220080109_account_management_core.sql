create extension if not exists pgcrypto with schema extensions;

create table public.account_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

create table public.tracked_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid,
  roblox_user_id text not null check (roblox_user_id ~ '^[0-9]{1,24}$'),
  username text not null check (char_length(trim(username)) between 1 and 64),
  created_at timestamptz not null default now(),
  unique (user_id, roblox_user_id),
  unique (id, user_id),
  foreign key (group_id, user_id) references public.account_groups(id, user_id) on delete set null (group_id)
);

create index tracked_accounts_user_created_idx on public.tracked_accounts(user_id, created_at desc);

create table public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.tracked_accounts(id, user_id) on delete cascade
);

create table public.account_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null,
  status text not null check (status in ('online', 'offline', 'disconnected')),
  game_name text,
  server_id text,
  error_message text,
  level integer not null default 0 check (level >= 0),
  player_status text,
  runtime_seconds bigint not null default 0 check (runtime_seconds >= 0),
  session_farmed numeric(18,2) not null default 0 check (session_farmed >= 0),
  per_hour numeric(18,2) not null default 0 check (per_hour >= 0),
  since_last_report numeric(18,2) not null default 0 check (since_last_report >= 0),
  all_time_farmed numeric(18,2) not null default 0 check (all_time_farmed >= 0),
  received_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.tracked_accounts(id, user_id) on delete cascade
);

create index account_reports_user_received_idx on public.account_reports(user_id, received_at desc);
create index account_reports_account_received_idx on public.account_reports(account_id, received_at desc);

alter table public.account_groups enable row level security;
alter table public.tracked_accounts enable row level security;
alter table public.webhook_endpoints enable row level security;
alter table public.account_reports enable row level security;

create policy "Users manage their own groups" on public.account_groups
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own tracked accounts" on public.tracked_accounts
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users read their own webhook endpoints" on public.webhook_endpoints
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users create webhook endpoints for their accounts" on public.webhook_endpoints
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.tracked_accounts a where a.id = account_id and a.user_id = (select auth.uid())
    )
  );
create policy "Users disable their own webhook endpoints" on public.webhook_endpoints
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete their own webhook endpoints" on public.webhook_endpoints
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Users read their own reports" on public.account_reports
  for select to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.account_groups to authenticated;
grant select, insert, update, delete on public.tracked_accounts to authenticated;
grant select, insert, update, delete on public.webhook_endpoints to authenticated;
grant select on public.account_reports to authenticated;
grant usage, select on sequence public.account_reports_id_seq to authenticated;
