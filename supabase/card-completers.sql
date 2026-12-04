-- Stamp card completers: who filled their card this term.
--
-- Paste into the SQL editor of the club Supabase project after schema.sql.
-- Safe to run more than once. It adds one table and one trigger; it does not
-- replace check_in() or touch any existing row.
--
-- HOW IT WORKS
--
-- The card is five stamps (CARD_SLOTS in src/lib/attendance.js). For
-- fall-2026 the Claude Showcase on Dec 8 is the fifth and last session. Every
-- time a check-in row lands, a trigger counts that address's distinct sessions
-- in the same term. When the count reaches CARD_SIZE the person is written to
-- public.card_completers once, with the name they gave on that check-in and the
-- session that completed the card. A trigger on checkins, rather than a change
-- inside check_in(), means officer-added check-ins count too.
--
-- The table follows the rest of schema.sql: RLS on, no policies, no grants, so
-- the public anon key can never read the list. Officers read it in the
-- dashboard:
--
--   select name, email, completed_at from public.card_completers
--   where term = 'fall-2026' order by completed_at;

create table if not exists public.card_completers (
  term                 text        not null,
  email                citext      not null,
  name                 text        not null,
  stamps               smallint    not null,
  completed_session_id uuid        references public.sessions (id) on delete set null,
  completed_at         timestamptz not null default now(),
  primary key (term, email)
);

alter table public.card_completers enable row level security;
revoke all on public.card_completers from anon, authenticated;

create or replace function public.record_card_completer()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  card_size constant smallint := 5;  -- CARD_SIZE: keep equal to CARD_SLOTS
  v_term   text;
  v_stamps int;
begin
  select term into v_term from public.sessions where id = new.session_id;

  select count(distinct c.session_id) into v_stamps
  from public.checkins c
  join public.sessions s on s.id = c.session_id
  where c.email = new.email
    and s.term = v_term;

  if v_stamps >= card_size then
    insert into public.card_completers
      (term, email, name, stamps, completed_session_id, completed_at)
    values
      (v_term, new.email, new.name, v_stamps, new.session_id, new.created_at)
    on conflict (term, email) do nothing;
  end if;

  return new;
end;
$fn$;

revoke all on function public.record_card_completer() from public, anon, authenticated;

drop trigger if exists checkins_record_card_completer on public.checkins;
create trigger checkins_record_card_completer
  after insert on public.checkins
  for each row execute function public.record_card_completer();

-- Backfill: anyone who already has five or more stamps this term. Uses the
-- name from the check-in that took them to five.
insert into public.card_completers
  (term, email, name, stamps, completed_session_id, completed_at)
select term, email, name, stamps, session_id, created_at
from (
  select s.term, c.email, c.name, c.session_id, c.created_at,
         count(*) over (partition by s.term, c.email) as stamps,
         row_number() over (partition by s.term, c.email
                            order by c.created_at) as n
  from public.checkins c
  join public.sessions s on s.id = c.session_id
) t
where n = 5
on conflict (term, email) do nothing;
