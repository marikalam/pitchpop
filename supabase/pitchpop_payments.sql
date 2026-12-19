-- PitchPop payments, studio families and the owner's family ranking
-- (Settings -> Owner in PitchPop and MathPop: PitchPopPlanCard.jsx,
-- UsageCard.jsx). Applied to the shared project as the migrations
-- "pitchpop_payments_studio_usage" and "my_gifts_owner_free". Safe to run
-- again.

-- PitchPop payments switch: null = off (free for everyone). The app reads
-- it (plan.js) through the existing "Everyone can read the Plus start day"
-- policy on plus_config.
alter table public.plus_config add column if not exists pitchpop_paid_since date;

-- Studio families: an account signed up with one of these emails gets
-- PitchPop Family free. Only the owner functions below read or change it.
create table if not exists public.pitchpop_studio_emails (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  studio text not null default 'Renee''s Music Studio' check (char_length(studio) between 1 and 80),
  added_at timestamptz not null default now()
);
alter table public.pitchpop_studio_emails enable row level security;

-- PitchPop Family free: the owner's own account, a gift from the owner,
-- or a studio family's email. (Replaces my_gifts in plus_gifts.sql.)
create or replace function public.my_gifts() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mathpop', exists (select 1 from plus_gifts where owner_id = auth.uid() and app = 'mathpop'),
    'pitchpop', is_pop_owner()
      or exists (select 1 from plus_gifts where owner_id = auth.uid() and app = 'pitchpop')
      or exists (select 1 from pitchpop_studio_emails s join auth.users u on lower(u.email) = s.email where u.id = auth.uid()),
    'studio', (select s.studio from pitchpop_studio_emails s join auth.users u on lower(u.email) = s.email where u.id = auth.uid())
  );
$$;

-- The owner's settings: payments, the studio list.
create or replace function public.owner_pitchpop_plan() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_pop_owner() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'paidSince', (select pitchpop_paid_since from plus_config where id = 1),
    'studio', (select coalesce(jsonb_agg(jsonb_build_object(
        'email', s.email, 'studio', s.studio, 'addedAt', s.added_at,
        'signedUp', exists (select 1 from auth.users u where lower(u.email) = s.email)
      ) order by s.studio, s.email), '[]') from pitchpop_studio_emails s)
  );
end;
$$;

-- On: from today (or the day it was already on since). Off: null.
create or replace function public.owner_set_pitchpop_payments(turn_on boolean) returns date
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  if not is_pop_owner() then raise exception 'not allowed'; end if;
  update plus_config set pitchpop_paid_since =
    case when turn_on then coalesce(pitchpop_paid_since, current_date) else null end
  where id = 1
  returning pitchpop_paid_since into d;
  return d;
end;
$$;

create or replace function public.owner_set_studio_email(addr text, add boolean, studio_name text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(addr));
begin
  if not is_pop_owner() then raise exception 'not allowed'; end if;
  if add then
    insert into pitchpop_studio_emails (email, studio)
      values (e, coalesce(nullif(btrim(studio_name), ''), 'Renee''s Music Studio'))
      on conflict (email) do update set studio = excluded.studio;
  else
    delete from pitchpop_studio_emails where email = e;
  end if;
  return add;
end;
$$;

-- Families ranked by how much they use PitchPop and MathPop: PitchPop
-- practice minutes and rounds plus MathPop rounds, games and sheets, for
-- the last 7 days (score7) and all time (score). Built on
-- pitchpop_family_stats() and mathpop_family_stats().
create or replace function public.owner_usage_ranking() returns jsonb
language plpgsql security definer set search_path = public as $$
declare pp jsonb; mp jsonb;
begin
  if not is_pop_owner() then raise exception 'not allowed'; end if;
  pp := case when pitchpop_can_view_stats() then pitchpop_family_stats() else '[]'::jsonb end;
  mp := case when mathpop_can_view_stats() then mathpop_family_stats() else '[]'::jsonb end;
  return (
    with p as (
      select f->>'email' email, (f->>'lastActive') last_active,
        jsonb_array_length(f->'players') players,
        (select coalesce(sum((x->>'rounds')::int), 0) from jsonb_array_elements(f->'players') x) rounds,
        (select coalesce(sum((x->>'rounds7')::int), 0) from jsonb_array_elements(f->'players') x) rounds7,
        (select coalesce(sum((x->>'minutes')::int), 0) from jsonb_array_elements(f->'players') x) minutes,
        (select coalesce(sum((x->>'minutes7')::int), 0) from jsonb_array_elements(f->'players') x) minutes7
      from jsonb_array_elements(pp) f
    ), m as (
      select f->>'email' email, (f->>'lastActive') last_active,
        jsonb_array_length(f->'players') players,
        (select coalesce(sum((x->>'rounds')::int + (x->>'games')::int + (x->>'sheets')::int), 0) from jsonb_array_elements(f->'players') x) rounds,
        (select coalesce(sum((x->>'rounds7')::int + (x->>'sheets7')::int), 0) from jsonb_array_elements(f->'players') x) rounds7
      from jsonb_array_elements(mp) f
    ), j as (
      select coalesce(p.email, m.email) email,
        coalesce(p.rounds, 0) pp_rounds, coalesce(p.rounds7, 0) pp_rounds7,
        coalesce(p.minutes, 0) pp_minutes, coalesce(p.minutes7, 0) pp_minutes7,
        coalesce(m.rounds, 0) mp_rounds, coalesce(m.rounds7, 0) mp_rounds7,
        greatest(coalesce(p.players, 0), coalesce(m.players, 0)) players,
        greatest(p.last_active, m.last_active) last_active
      from p full join m on p.email = m.email
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'email', email, 'players', players, 'lastActive', last_active,
      'pitchpop', jsonb_build_object('rounds', pp_rounds, 'rounds7', pp_rounds7, 'minutes', pp_minutes, 'minutes7', pp_minutes7),
      'mathpop', jsonb_build_object('rounds', mp_rounds, 'rounds7', mp_rounds7),
      'score', pp_rounds + pp_minutes + mp_rounds,
      'score7', pp_rounds7 + pp_minutes7 + mp_rounds7
    ) order by (pp_rounds7 + pp_minutes7 + mp_rounds7) desc, (pp_rounds + pp_minutes + mp_rounds) desc, last_active desc nulls last), '[]')
    from j
  );
end;
$$;

revoke all on function public.owner_pitchpop_plan() from public, anon;
revoke all on function public.owner_set_pitchpop_payments(boolean) from public, anon;
revoke all on function public.owner_set_studio_email(text, boolean, text) from public, anon;
revoke all on function public.owner_usage_ranking() from public, anon;
grant execute on function public.owner_pitchpop_plan() to authenticated;
grant execute on function public.owner_set_pitchpop_payments(boolean) to authenticated;
grant execute on function public.owner_set_studio_email(text, boolean, text) to authenticated;
grant execute on function public.owner_usage_ranking() to authenticated;
