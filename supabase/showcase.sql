-- Claude Showcase submissions: members putting forward what they are building
-- with Claude, for the showcase event and possibly to share with Anthropic.
--
-- Run this in the Supabase SQL editor. RUN schema.sql FIRST: the function below
-- calls public.is_member_email(), which lives there. Nothing in the repository
-- runs migrations; this file is applied by a person, once, by hand. It is safe
-- to run again.
--
-- Same posture as features.sql, and that file's header is the long version:
--
--   1. RLS ON, NO POLICY. anon can do nothing to the table directly;
--      submit_showcase() is the entire public API.
--   2. NO READER. Nothing granted to anon returns a row, a count or an
--      existence check. This table holds names and Northeastern emails.
--   3. NO ORACLE. submit_showcase() answers { ok: true } whether the
--      submission was new or a repeat, and never says which.
--   4. SHAPE, NOT MEMBERSHIP, for option keys the browser sends (stage,
--      present). The option lists live in src/lib/showcase.js and may change.
--
-- THIS TABLE HOLDS PERSONAL DATA (names, emails). Before anything is shared
-- with Anthropic, export only what the people submitting were told would be
-- shared.

create extension if not exists "pgcrypto";  -- gen_random_uuid()
create extension if not exists "citext";    -- case-insensitive email column

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

-- One row per (event, email, project). `event` is the showcase this was
-- submitted for (SHOWCASE_EVENT in src/lib/showcase.js, e.g. '2026-12'), so a
-- later showcase reuses the table without mixing its submissions with this one.
create table if not exists public.showcase_submissions (
  id          uuid        primary key default gen_random_uuid(),
  event       text        not null,
  name        text        not null,
  email       citext      not null,
  project     text        not null,
  project_key text        generated always as (lower(btrim(project))) stored,
  summary     text        not null,
  stage       text        not null,
  link        text        not null,
  present     text        not null,
  submissions integer     not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Shape constraints. Also checked in src/lib/showcase.js; the database wins.
-- ---------------------------------------------------------------------------

alter table public.showcase_submissions drop constraint if exists showcase_event_shape;
alter table public.showcase_submissions add constraint showcase_event_shape
  check (event ~ '^[a-z0-9_-]{1,32}$');

-- The leading =, +, - or @ guard stops a name or project title becoming a
-- formula when the table is exported to a spreadsheet.
alter table public.showcase_submissions drop constraint if exists showcase_name_shape;
alter table public.showcase_submissions add constraint showcase_name_shape
  check (
    length(btrim(name)) between 1 and 120
    and name !~ '^[[:space:]]*[=+@-]'
  );

alter table public.showcase_submissions drop constraint if exists showcase_email_shape;
alter table public.showcase_submissions add constraint showcase_email_shape
  check (
    length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:].]+(\.[^@[:space:].]+)+$'
  );

alter table public.showcase_submissions drop constraint if exists showcase_project_shape;
alter table public.showcase_submissions add constraint showcase_project_shape
  check (
    length(btrim(project)) between 1 and 120
    and project !~ '^[[:space:]]*[=+@-]'
  );

alter table public.showcase_submissions drop constraint if exists showcase_summary_shape;
alter table public.showcase_submissions add constraint showcase_summary_shape
  check (length(btrim(summary)) between 1 and 300);

alter table public.showcase_submissions drop constraint if exists showcase_stage_shape;
alter table public.showcase_submissions add constraint showcase_stage_shape
  check (stage ~ '^[a-z0-9_]{1,32}$');

alter table public.showcase_submissions drop constraint if exists showcase_present_shape;
alter table public.showcase_submissions add constraint showcase_present_shape
  check (present ~ '^[a-z0-9_]{1,32}$');

-- http and https only, so a javascript: or data: URL can never be stored and
-- later clicked out of the dashboard.
alter table public.showcase_submissions drop constraint if exists showcase_link_shape;
alter table public.showcase_submissions add constraint showcase_link_shape
  check (
    length(link) <= 500
    and link ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'
  );

alter table public.showcase_submissions drop constraint if exists showcase_submissions_positive;
alter table public.showcase_submissions add constraint showcase_submissions_positive
  check (submissions >= 1);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

-- The same person resubmitting the same project for the same showcase updates
-- their row instead of adding one.
create unique index if not exists showcase_submissions_event_email_project_key
  on public.showcase_submissions (event, email, project_key);

create index if not exists showcase_submissions_event_created_idx
  on public.showcase_submissions (event, created_at);

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

alter table public.showcase_submissions enable row level security;

revoke all on public.showcase_submissions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- submit_showcase(): the only thing anon may call against this table.
-- ---------------------------------------------------------------------------

create or replace function public.submit_showcase(
  p_event   text,
  p_name    text,
  p_email   text,
  p_project text,
  p_summary text,
  p_stage   text,
  p_link    text,
  p_present text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_event   text;
  v_name    text;
  v_email   citext;
  v_project text;
  v_summary text;
  v_stage   text;
  v_link    text;
  v_present text;
begin
  v_event   := lower(btrim(coalesce(p_event, '')));
  v_name    := btrim(coalesce(p_name, ''));
  v_email   := lower(btrim(coalesce(p_email, '')))::citext;
  v_project := btrim(coalesce(p_project, ''));
  v_summary := btrim(coalesce(p_summary, ''));
  v_stage   := lower(btrim(coalesce(p_stage, '')));
  v_link    := btrim(coalesce(p_link, ''));
  v_present := lower(btrim(coalesce(p_present, '')));

  if v_event !~ '^[a-z0-9_-]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'event_invalid');
  end if;

  if v_name = '' or length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'name_required');
  end if;
  if coalesce(p_name, '') ~ '^[[:space:]]*[=+@-]' then
    return jsonb_build_object('ok', false, 'reason', 'name_invalid');
  end if;

  if length(v_email) > 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:].]+(\.[^@[:space:].]+)+$' then
    return jsonb_build_object('ok', false, 'reason', 'email_invalid');
  end if;
  -- Northeastern addresses only; the domain list lives in is_member_email()
  -- in schema.sql.
  if not public.is_member_email(v_email) then
    return jsonb_build_object('ok', false, 'reason', 'email_domain');
  end if;

  if v_project = '' or length(v_project) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'project_required');
  end if;
  if coalesce(p_project, '') ~ '^[[:space:]]*[=+@-]' then
    return jsonb_build_object('ok', false, 'reason', 'project_invalid');
  end if;

  if v_summary = '' then
    return jsonb_build_object('ok', false, 'reason', 'summary_required');
  end if;
  if length(v_summary) > 300 then
    return jsonb_build_object('ok', false, 'reason', 'summary_too_long');
  end if;

  if v_stage !~ '^[a-z0-9_]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'stage_required');
  end if;

  if v_link = '' then
    return jsonb_build_object('ok', false, 'reason', 'link_required');
  end if;
  if length(v_link) > 500 then
    return jsonb_build_object('ok', false, 'reason', 'link_too_long');
  end if;
  if v_link !~* '^https?://[^[:space:]/?#]+[^[:space:]]*$' then
    return jsonb_build_object('ok', false, 'reason', 'link_invalid');
  end if;

  if v_present !~ '^[a-z0-9_]{1,32}$' then
    return jsonb_build_object('ok', false, 'reason', 'present_required');
  end if;

  insert into public.showcase_submissions
    (event, name, email, project, summary, stage, link, present)
  values
    (v_event, v_name, v_email, v_project, v_summary, v_stage, v_link, v_present)
  on conflict (event, email, project_key) do update
    set name        = excluded.name,
        project     = excluded.project,
        summary     = excluded.summary,
        stage       = excluded.stage,
        link        = excluded.link,
        present     = excluded.present,
        submissions = public.showcase_submissions.submissions + 1,
        updated_at  = now();

  -- One answer, always the same. See rule 3.
  return jsonb_build_object('ok', true);
end;
$fn$;

revoke execute on function
  public.submit_showcase(text, text, text, text, text, text, text, text) from public;

grant execute on function
  public.submit_showcase(text, text, text, text, text, text, text, text) to anon;

-- ---------------------------------------------------------------------------
-- Officer queries (run in the SQL editor; anon cannot).
-- ---------------------------------------------------------------------------
--
-- Everything for the December 2026 showcase, presenters first:
--
--   select name, email, project, summary, stage, link, present, created_at
--   from public.showcase_submissions
--   where event = '2026-12'
--   order by (present = 'yes') desc, (present = 'maybe') desc, created_at;
--
-- Just the presenter lineup:
--
--   select name, project, link
--   from public.showcase_submissions
--   where event = '2026-12' and present = 'yes'
--   order by created_at;
