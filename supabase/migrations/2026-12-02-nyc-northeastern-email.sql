-- NYC sign-up: require a Northeastern email (2026-12-02).
--
-- Replaces submit_nyc_signup() with the version in supabase/nyc-signups.sql,
-- which now calls is_member_email() (from schema.sql) and answers
-- { ok: false, reason: 'email_domain' } for any other address, the same rule
-- as /join. Same inputs as the live function, so this REPLACES it rather than
-- adding a second copy. Existing rows are kept. Safe to run more than once.

begin;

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

  -- Northeastern only; the domain list lives in is_member_email() in schema.sql.
  if not public.is_member_email(v_email) then
    return jsonb_build_object('ok', false, 'reason', 'email_domain');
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

commit;

notify pgrst, 'reload schema';

-- Check: exactly one submit_nyc_signup, with these five inputs.
select proname, pg_get_function_identity_arguments(oid) as inputs
from pg_proc
where pronamespace = 'public'::regnamespace and proname = 'submit_nyc_signup';
