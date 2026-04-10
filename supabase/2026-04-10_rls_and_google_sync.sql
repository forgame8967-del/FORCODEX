alter table public.schedules
  alter column user_id set not null;

alter table public.integrations_google
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists schedules_user_source_external_uid_key
on public.schedules(user_id, source, external_uid)
where external_uid <> '';

alter table public.schedules enable row level security;
alter table public.integrations_google enable row level security;

drop policy if exists "schedules_select_own" on public.schedules;
create policy "schedules_select_own"
on public.schedules
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "schedules_insert_own" on public.schedules;
create policy "schedules_insert_own"
on public.schedules
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "schedules_update_own" on public.schedules;
create policy "schedules_update_own"
on public.schedules
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "schedules_delete_own" on public.schedules;
create policy "schedules_delete_own"
on public.schedules
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "integrations_google_select_own" on public.integrations_google;
create policy "integrations_google_select_own"
on public.integrations_google
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "integrations_google_insert_own" on public.integrations_google;
create policy "integrations_google_insert_own"
on public.integrations_google
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "integrations_google_update_own" on public.integrations_google;
create policy "integrations_google_update_own"
on public.integrations_google
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "integrations_google_delete_own" on public.integrations_google;
create policy "integrations_google_delete_own"
on public.integrations_google
for delete
to authenticated
using (auth.uid() = user_id);
