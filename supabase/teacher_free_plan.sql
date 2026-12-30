-- Families who say at sign-up that they heard about us from a music
-- teacher or music studio get PitchPop Family free: PitchPop only, not
-- MathPop Plus. 'Teacher or school' is what app versions before 1.16, and
-- MathPop, call that choice.
create or replace function public.gift_teacher_school() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.raw_user_meta_data->>'heard' in ('Music teacher or music studio', 'Teacher or school') then
    insert into plus_gifts (owner_id, app)
      select new.id, 'pitchpop'
      where not exists (select 1 from plus_gifts g where g.owner_id = new.id and g.app = 'pitchpop');
  end if;
  return new;
end;
$$;

-- On auth.users already: create trigger gift_teacher_school after insert or
-- update of raw_user_meta_data on auth.users for each row execute function
-- gift_teacher_school();
