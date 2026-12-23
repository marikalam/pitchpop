-- PitchPop Family bought straight from Apple (no RevenueCat): applied to
-- the shared Supabase project on 2026-12-23. Written only by the
-- verify-pitchpop edge function (supabase/functions/verify-pitchpop).
create table if not exists public.pitchpop_paid (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  product_id text not null,
  original_transaction_id text not null unique,
  lifetime boolean not null default false,
  expires_at timestamptz,
  trial boolean not null default false,
  started timestamptz,
  revoked boolean not null default false,
  environment text not null,
  updated_at timestamptz not null default now()
);
alter table public.pitchpop_paid enable row level security;
create policy "Families read their own PitchPop plan" on public.pitchpop_paid
  for select to authenticated using (owner_id = auth.uid());

-- my_pitchpop_plan(): { active, lifetime, expires, trial, product,
-- environment } for the signed-in family.
-- pitchpop_trial_families(): the owner's trial list, from pitchpop_paid
-- and (older versions) pitchpop_plans.
