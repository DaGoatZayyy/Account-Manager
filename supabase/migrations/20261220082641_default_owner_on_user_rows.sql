-- Use the signed-in Supabase user as the default owner of browser-created rows.
alter table public.account_groups
  alter column user_id set default auth.uid();

alter table public.tracked_accounts
  alter column user_id set default auth.uid();
