-- Polls: anonymous ballots.
--
-- Run this AFTER schema.sql, which sets up the attendance side. The two
-- features share a project but deliberately share no identity: attendance keys
-- everything on a Northeastern email, and nothing in this file records one.
--
-- WHAT ANONYMITY MEANS HERE, CONCRETELY
--
--   * A ballot row is a poll slug, an answers blob, and a timestamp. There is
--     no email column, no name column, no session column, and no IP column, so
--     there is no column to join a ballot back to a person with.
--   * created_at is rounded to the hour. A precise timestamp is a fingerprint:
--     with a room of thirty people and second-level timestamps, the order
--     people pressed submit is recoverable, and anyone who watched the room
--     knows that order. Rounding costs nothing analytically and removes it.
--   * cast_ballot() returns only ok. It never reads a ballot back, so the
--     endpoint the public can reach cannot be turned into a reader.
--   * poll_results() returns counts, never rows. The smallest thing it will
--     answer is "how many chose this option".
--
-- The poll DEFINITION is not in this database. It lives in the repository as
-- JSON under src/lib/polls/, because a poll is authored, reviewed and versioned
-- like copy rather than administered like data. This table only holds what
-- people answered.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.ballots (
  id         uuid        primary key default gen_random_uuid(),
  poll_slug  text        not null,
  answers    jsonb       not null,
  -- Rounded to the hour on write. See the note above: this is a privacy
  -- decision, not a laziness about precision.
  created_at timestamptz not null default date_trunc('hour', now())
);

create index if not exists ballots_poll_idx on public.ballots (poll_slug);

-- Deny by default, exactly as the attendance tables do. No policies, so anon
-- reaches this table only through the two functions below.
alter table public.ballots enable row level security;
revoke all on public.ballots from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public API, function 1: cast a ballot.
--
-- Returns { ok } and nothing else. Deliberately not the ballot, not an id, and
-- not a count: anything it returned would be a reader, and the whole point of
-- this endpoint is that it only writes.
--
-- There is no dedupe and there cannot be. Deduping requires knowing who is
-- voting, which is the thing this feature has chosen not to know. The spec
-- states the same trade in plain words on the hub screen.
--
-- BOUNDS (audit finding 3 and ADV N3). The endpoint is public, so it bounds
-- what one anonymous POST can put in the table without knowing the poll
-- definition, which lives in the repository and not here:
--
--   * The slug must look like a slug: ^[a-z0-9][a-z0-9-]{0,63}$, which every
--     file in src/lib/polls/ uses. Anything else is refused, so the table
--     cannot be used as free storage under arbitrary keys.
--   * The whole answers blob is at most 8 KB of JSON text and at most 64 keys.
--   * Any one string answer (a write-in, or one element of an array answer) is
--     at most 1000 characters. The text input caps itself at 400 by default
--     (BallotQuestion.jsx); a poll that sets maxLength must stay at or below
--     1000 or its long answers will be refused.
--   * Entries the browser never produces are DROPPED rather than refused, so a
--     real voter is never stuck on "try once more" over something they did
--     not type: a key that is not "section.question" in lowercase slug form,
--     and a value that is not a string, null, or an array of strings/nulls
--     (at most 32 elements). If nothing survives, the ballot is refused.
--
-- The database does NOT know when a poll opens or closes. opensAt/closesAt
-- live only in the poll JSON, so a ballot cast after the close is still
-- accepted. Enforcing that would need the windows copied into a table, which
-- is a product decision, not a bound, so it is deliberately not done here.
-- ---------------------------------------------------------------------------

create or replace function public.cast_ballot(
  p_slug    text,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_slug  text;
  v_clean jsonb := '{}'::jsonb;
  r       record;
begin
  v_slug := btrim(coalesce(p_slug, ''));

  if v_slug = '' then
    return jsonb_build_object('ok', false, 'reason', 'poll_required');
  end if;

  if v_slug !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    return jsonb_build_object('ok', false, 'reason', 'poll_invalid');
  end if;

  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    return jsonb_build_object('ok', false, 'reason', 'answers_invalid');
  end if;

  -- A ceiling on the whole blob, measured as the JSON text the browser sent.
  -- pg_column_size, which this used before, measures the compressed datum,
  -- and a repetitive payload compresses far below what it costs to read back.
  if octet_length(p_answers::text) > 8192
     or (select count(*) from jsonb_object_keys(p_answers)) > 64 then
    return jsonb_build_object('ok', false, 'reason', 'answers_too_large');
  end if;

  for r in select key, value from jsonb_each(p_answers) loop
    -- answerKey() in src/lib/polls.js: "sectionKey.questionKey".
    continue when r.key !~ '^[a-z0-9][a-z0-9_-]{0,63}\.[a-z0-9][a-z0-9_-]{0,63}$';

    if jsonb_typeof(r.value) = 'string' then
      if length(r.value #>> '{}') > 1000 then
        return jsonb_build_object('ok', false, 'reason', 'answer_too_long');
      end if;
    elsif jsonb_typeof(r.value) = 'array' then
      -- Slots and multi-select: option keys, with null for an empty slot.
      continue when jsonb_array_length(r.value) > 32
        or exists (
          select 1 from jsonb_array_elements(r.value) e
          where jsonb_typeof(e) not in ('string', 'null')
        );
      if exists (
        select 1 from jsonb_array_elements(r.value) e
        where jsonb_typeof(e) = 'string' and length(e #>> '{}') > 1000
      ) then
        return jsonb_build_object('ok', false, 'reason', 'answer_too_long');
      end if;
    elsif jsonb_typeof(r.value) <> 'null' then
      continue;  -- numbers, booleans, objects: the ballot never sends these
    end if;

    v_clean := v_clean || jsonb_build_object(r.key, r.value);
  end loop;

  if v_clean = '{}'::jsonb then
    return jsonb_build_object('ok', false, 'reason', 'answers_invalid');
  end if;

  insert into public.ballots (poll_slug, answers) values (v_slug, v_clean);

  return jsonb_build_object('ok', true);
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Public API, function 2: results.
--
-- Counts only, and only per option. The shape is
--   { "total": 78, "questions": { "timing.night": { "thu": 32, "wed": 19 } } }
-- which is everything the results line on the hub needs and nothing else.
--
-- Write-in text is NOT returned. Free text is the one answer in a poll that can
-- identify its author, because people write like themselves, and a public
-- endpoint handing it out would quietly undo the anonymity every other decision
-- here protects. Officers read write-ins in the dashboard against a real
-- authenticated role, which is not this.
--
-- ONLY OPTION-SHAPED VALUES ARE TALLIED (audit finding 3). The ballot endpoint
-- is public, so a tally must not be able to surface attacker prose as a
-- "winner". A choice is counted only if it looks like an option key in the
-- poll files, a short lowercase token: ^[a-z0-9][a-z0-9_-]{0,31}$
-- ("money-moves", "fix-northeastern", "yes"). Question keys must look like
-- "section.question". A slug that is not slug-shaped returns an empty tally.
-- This cannot tell a real option from a made-up token such as "pwned"; the
-- client's outcomeLine() names a winner only if it is a known option of the
-- poll, which closes that half.
-- ---------------------------------------------------------------------------

create or replace function public.poll_results(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $fn$
  with rows as (
    select answers from public.ballots
    where poll_slug = btrim(p_slug)
      and btrim(p_slug) ~ '^[a-z0-9][a-z0-9-]{0,63}$'
  ),
  -- One row per (question, chosen option). An array answer contributes one row
  -- per element, which is what makes multi-select and ranked slots tally with
  -- the same expression as a single choice.
  choices as (
    select
      kv.key as question,
      case
        when jsonb_typeof(kv.value) = 'array' then elem.value
        else kv.value
      end as choice
    from rows
    cross join lateral jsonb_each(rows.answers) as kv
    left join lateral jsonb_array_elements(
      case when jsonb_typeof(kv.value) = 'array' then kv.value else '[]'::jsonb end
    ) as elem on true
    -- Option-shaped strings only. This drops write-in prose and anything else
    -- that is not a short lowercase token, which is exactly the intent.
    where kv.key ~ '^[a-z0-9][a-z0-9_-]{0,63}\.[a-z0-9][a-z0-9_-]{0,63}$'
      and jsonb_typeof(coalesce(elem.value, kv.value)) = 'string'
      and (coalesce(elem.value, kv.value) #>> '{}') ~ '^[a-z0-9][a-z0-9_-]{0,31}$'
  )
  select jsonb_build_object(
    'total', (select count(*) from rows),
    'questions', coalesce((
      select jsonb_object_agg(question, tally)
      from (
        select question, jsonb_object_agg(choice #>> '{}', n) as tally
        from (
          select question, choice, count(*) as n
          from choices
          group by question, choice
        ) per_choice
        group by question
      ) per_question
    ), '{}'::jsonb)
  );
$fn$;

grant execute on function public.cast_ballot(text, jsonb) to anon;
grant execute on function public.poll_results(text) to anon;
