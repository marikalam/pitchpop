-- Per-family stats for the owner (StatsScreen.jsx FamilyDetails), and
-- roughly where each family uses PitchPop from: the phone's time zone and
-- region setting (cloud.js saveFamilyPlace), never a precise location.
-- Applied to the project as migration pitchpop_family_details.

create table if not exists public.pitchpop_family_places (
  owner_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  time_zone text check (char_length(time_zone) <= 64),
  region text check (char_length(region) <= 8),
  lang text check (char_length(lang) <= 16),
  platform text check (platform in ('iphone', 'ipad', 'web')),
  app_version text check (char_length(app_version) <= 20),
  updated_at timestamptz not null default now()
);
alter table public.pitchpop_family_places enable row level security;
create policy "A family saves its own place" on public.pitchpop_family_places
  for insert to authenticated with check (owner_id = auth.uid());
create policy "A family updates its own place" on public.pitchpop_family_places
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "A family reads its own place" on public.pitchpop_family_places
  for select to authenticated using (owner_id = auth.uid());
grant select, insert, update on public.pitchpop_family_places to authenticated;

-- pitchpop_family_stats(): only for stats viewers. Each family account
-- (email, joined, last sign-in, place) with, per player: rounds (this week
-- and the recent ones kept), right / answered, practice minutes (this week
-- and in all), practices, days played, stickers and when they last played.
-- Other families' children show as Player 1, 2...
-- (Full definition: see the pitchpop_family_details migration.)

-- Later (migration family_stats_names_no_location): no location. The
-- time_zone, region and lang columns were dropped; the places table keeps
-- only the device and app version. Each family shows the grown-up's first
-- and last name from sign-up (user metadata first_name / last_name).
