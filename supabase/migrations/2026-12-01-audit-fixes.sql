-- Forward migration: audit fixes, 2026-12-01.
--
-- NOT YET APPLIED to any Supabase project. Paste this whole file into the
-- Supabase SQL editor (as the project owner) to apply it. It is safe to run
-- more than once: every statement is CREATE OR REPLACE or a GRANT/REVOKE.
-- It changes function bodies only. No table, column, constraint or row is
-- touched, and existing grants are restated so nothing loses access.
--
-- The same function bodies live in the source files, which stay the source of
-- truth for a fresh project: supabase/signups.sql, supabase/nyc-signups.sql and
-- supabase/polls.sql. Tests: npm run test:db, test:nyc-db, test:polls-db.
--
-- WHAT CHANGES
--
--   1. submit_signup() and submit_nyc_signup(): first submission wins. A repeat
--      for an address already on file no longer overwrites the stored name or
--      answers; it only bumps `submissions` and `updated_at`. The response is
--      still { ok: true } either way, so the form is unchanged and there is no
--      "already signed up" oracle. (Audit finding 4: anyone could overwrite
--      anyone's signup by resubmitting their address.) A person who wants to
--      change their answers now asks an officer, until there is email
--      verification.
--
--   2. cast_ballot(): the slug must match ^[a-z0-9][a-z0-9-]{0,63}$ (new reason
--      'poll_invalid'); the answers blob is capped at 8 KB of JSON text and 64
--      keys; any one string answer at 1000 characters (new reason
--      'answer_too_long'); entries the ballot never sends (keys not shaped
--      "section.question", numbers, booleans, objects, nested arrays, arrays
--      over 32) are dropped; a ballot with nothing left is refused. (Audit
--      finding 3 and ADV N3.) The database still does not know poll open and
--      close times; those live only in src/lib/polls/*.json.
--
--   3. poll_results(): only option-shaped values (^[a-z0-9][a-z0-9_-]{0,31}$)
--      under "section.question" keys are tallied, so free text can never be
--      returned as a "winner". A non-slug slug returns an empty tally. Rows
--      already in the table are filtered the same way at read time; nothing is
--      deleted.
--
-- Requires schema.sql, signups.sql, nyc-signups.sql and polls.sql to have been
-- run already (it replaces functions they created).

begin;

-- ---------------------------------------------------------------------------
-- submit_signup  (from supabase/signups.sql)
-- ---------------------------------------------------------------------------

create or replace function public.submit_signup(
  p_name       text,
  p_email      text,
  p_class_year text,
  p_colleges   text[],
  p_meet_days  text[],
  p_interests  text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name  text;
  v_email citext;
  v_year  text;
  v_cols  text[];
  v_days  text[];
  v_ints  text[];
  v_term  text;
begin
  -- Normalise on write, the same way check_in() does: trim the name, lowercase
  -- and trim the address, so one person is one row rather than two halves.
  v_name  := btrim(coalesce(p_name, ''));
  v_email := lower(btrim(coalesce(p_email, '')))::citext;
  v_year  := lower(btrim(coalesce(p_class_year, '')));

  if v_name = '' or length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'name_required');
  end if;

  -- A name that begins with =, +, - or @ is read as a formula by Excel and
  -- Google Sheets when the roster is exported to CSV. Refused here rather than
  -- escaped on export, because the export is a button in the Supabase table
  -- editor that nobody controls.
  if left(v_name, 1) in ('=', '+', '-', '@') then
    return jsonb_build_object('ok', false, 'reason', 'name_invalid');
  end if;

  -- Shape first, then policy. The table's own constraint already bounds the
  -- shape; this repeats it so the caller gets a reason rather than an exception.
  if length(v_email) > 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:].]+(\.[^@[:space:].]+)+$' then
    return jsonb_build_object('ok', false, 'reason', 'email_invalid');
  end if;

  -- A Northeastern address, same rule as attendance, and the domain list lives
  -- in exactly one place: is_member_email() in schema.sql, which accepts
  -- northeastern.edu, husky.neu.edu and neu.edu. RUN schema.sql FIRST or this
  -- function does not exist and every submission raises.
  --
  -- WHY THE POLICY IS HERE AND NOT IN A CHECK CONSTRAINT. The table constraint
  -- above bounds SHAPE, which is an invariant: no row should ever hold
  -- something that is not an address. Which domains the club accepts is
  -- POLICY, and policy changes. If the board decides next year to take
  -- admitted students on personal addresses, that is an edit to this function
  -- and a redeploy of nothing, rather than a migration against a table with a
  -- year of rows in it that would now violate their own constraint.
  --
  -- This is deliberately the opposite call from unsubscribes.sql, which takes
  -- any address at all. Refusing an unsubscribe because the address looks
  -- unfamiliar leaves somebody receiving mail they asked to stop; refusing a
  -- signup from a stranger's gmail costs the club nothing it wanted.
  if not public.is_member_email(v_email) then
    return jsonb_build_object('ok', false, 'reason', 'email_domain');
  end if;

  if v_year !~ '^[a-z0-9_]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'year_required');
  end if;

  -- Drop anything that is not a plain token, de-duplicate, and cap the length.
  -- The browser is not a place to enforce anything, so whatever it sent is
  -- filtered rather than trusted. A garbage value is dropped silently instead
  -- of failing the whole submission: losing one checkbox is better than losing
  -- the signup.
  select coalesce(array_agg(distinct lower(btrim(v))), '{}')
    into v_cols
  from unnest(coalesce(p_colleges, '{}')) v
  where lower(btrim(v)) ~ '^[a-z0-9_]{1,32}$';

  select coalesce(array_agg(distinct lower(btrim(v))), '{}')
    into v_days
  from unnest(coalesce(p_meet_days, '{}')) v
  where lower(btrim(v)) ~ '^[a-z0-9_]{1,32}$';

  select coalesce(array_agg(distinct lower(btrim(v))), '{}')
    into v_ints
  from unnest(coalesce(p_interests, '{}')) v
  where lower(btrim(v)) ~ '^[a-z0-9_]{1,32}$';

  if array_length(v_cols, 1) is null then
    return jsonb_build_object('ok', false, 'reason', 'college_required');
  end if;

  if array_length(v_days, 1) is null then
    return jsonb_build_object('ok', false, 'reason', 'days_required');
  end if;

  if array_length(v_ints, 1) is null then
    return jsonb_build_object('ok', false, 'reason', 'interests_required');
  end if;

  if not (public.signup_tokens_ok(v_cols)
          and public.signup_tokens_ok(v_days)
          and public.signup_tokens_ok(v_ints)) then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  v_term := public.signup_term();

  -- Upsert, FIRST SUBMISSION WINS. A second submission this term for the same
  -- address keeps the stored name and answers and only counts up.
  --
  -- It used to replace them, and that let anyone holding the public key
  -- rewrite anyone else's row by submitting their address with new answers
  -- (audit finding 4). Nothing here proves the caller owns the address, so
  -- the caller cannot be allowed to change what is stored under it. Until there
  -- is email verification (double opt-in), a person who genuinely wants to
  -- change their answers asks an officer. created_at keeps the first time they
  -- signed up; updated_at is "last seen".
  --
  -- The response is identical either way, so this adds no oracle (rule 3).
  --
  -- added_to_list_at is deliberately NOT reset.
  insert into public.signups
    (name, email, class_year, colleges, meet_days, interests, term)
  values
    (v_name, v_email, v_year, v_cols, v_days, v_ints, v_term)
  on conflict (email, term) do update
    set submissions = public.signups.submissions + 1,
        updated_at  = now();

  -- Note what is NOT here: no id, no count, no report of whether this was an
  -- insert or an update. One answer, always the same. See rule 3.
  return jsonb_build_object('ok', true);
end;
$fn$;

revoke execute on function
  public.submit_signup(text, text, text, text[], text[], text[]) from public;
grant execute on function
  public.submit_signup(text, text, text, text[], text[], text[]) to anon;

-- ---------------------------------------------------------------------------
-- submit_nyc_signup  (from supabase/nyc-signups.sql)
-- ---------------------------------------------------------------------------

create or replace function public.submit_nyc_signup(
  p_name          text,
  p_email         text,
  p_major         text,
  p_meeting_month text,
  p_meet_days     text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name  text;
  v_email citext;
  v_major text;
  v_month text;
  v_days  text[];
begin
  v_name  := btrim(coalesce(p_name, ''));
  v_email := lower(btrim(coalesce(p_email, '')))::citext;
  v_major := lower(btrim(coalesce(p_major, '')));
  v_month := lower(btrim(coalesce(p_meeting_month, '')));

  if v_name = '' or length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'name_required');
  end if;

  -- Spreadsheet formula injection on CSV export; see signups.sql.
  if left(v_name, 1) in ('=', '+', '-', '@') then
    return jsonb_build_object('ok', false, 'reason', 'name_invalid');
  end if;

  if length(v_email) > 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:].]+(\.[^@[:space:].]+)+$' then
    return jsonb_build_object('ok', false, 'reason', 'email_invalid');
  end if;

  if v_major !~ '^[a-z0-9_]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'major_required');
  end if;

  if v_month !~ '^[a-z0-9_]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'month_required');
  end if;

  select coalesce(array_agg(distinct lower(btrim(v))), '{}')
    into v_days
  from unnest(coalesce(p_meet_days, '{}')) v
  where lower(btrim(v)) ~ '^[a-z0-9_]{1,32}$';

  if array_length(v_days, 1) is null then
    return jsonb_build_object('ok', false, 'reason', 'days_required');
  end if;

  if not public.signup_tokens_ok(v_days) then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  insert into public.nyc_signups (name, email, major, meeting_month, meet_days)
  values (v_name, v_email, v_major, v_month, v_days)
  -- First submission wins: a repeat for the same address keeps the stored name
  -- and answers and only counts up, so nobody can rewrite someone else's row
  -- by submitting their address (audit finding 4; see signups.sql). The
  -- response is the same either way, so this adds no oracle.
  on conflict (email) do update
    set submissions   = public.nyc_signups.submissions + 1,
        updated_at    = now();

  return jsonb_build_object('ok', true);
end;
$fn$;

revoke execute on function
  public.submit_nyc_signup(text, text, text, text, text[]) from public;
grant execute on function
  public.submit_nyc_signup(text, text, text, text, text[]) to anon;

-- ---------------------------------------------------------------------------
-- cast_ballot  (from supabase/polls.sql)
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

grant execute on function public.cast_ballot(text, jsonb) to anon;

-- ---------------------------------------------------------------------------
-- poll_results  (from supabase/polls.sql)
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

grant execute on function public.poll_results(text) to anon;

commit;
