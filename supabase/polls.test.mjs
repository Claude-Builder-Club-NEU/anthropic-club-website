/**
 * polls.sql, executed and exercised against a real Postgres (PGlite).
 *
 *   npm run test:polls-db
 *
 * Same approach as signups.test.mjs: it runs the real files in order
 * (schema.sql, polls.sql) and checks that the file executes, that anon can call
 * cast_ballot and poll_results and cannot read the table, that a real ballot
 * built from the poll JSON in src/lib/polls/ is accepted and tallied, and that
 * the bounds hold: bad slugs, oversized payloads and overlong answers are
 * refused, junk entries are dropped, and free text never appears in a tally.
 */
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");
const db = await PGlite.create({ extensions: { citext, pgcrypto } });

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${extra}`); }
};

await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  end $$;
`);

for (const file of ["schema.sql", "polls.sql"]) {
  try {
    await db.exec(readFileSync(`${REPO}/supabase/${file}`, "utf8"));
    console.log(`  ${file} executed`);
  } catch (e) {
    console.log(`  ${file} FAILED:`, e.message);
    process.exit(1);
  }
}
pass++;

console.log("\n== Idempotent: run polls.sql a second time ==");
try {
  await db.exec(readFileSync(`${REPO}/supabase/polls.sql`, "utf8"));
  ok("re-running the file is safe", true);
} catch (e) { ok("re-running the file is safe", false, e.message); }

const cast = async (slug, answers) =>
  (await db.query(`select public.cast_ballot($1, $2::jsonb) as r`,
    [slug, answers === undefined ? null : JSON.stringify(answers)])).rows[0].r;
const results = async (slug) =>
  (await db.query(`select public.poll_results($1) as r`, [slug])).rows[0].r;
const count = async () =>
  (await db.query(`select count(*)::int c from public.ballots`)).rows[0].c;
const reset = () => db.exec(`delete from public.ballots`);

// A real ballot for every poll file, shaped exactly as Ballot.jsx sends it:
// a flat "section.question" map; slots as an array of option keys (null for
// an empty slot), single as one key, multi as an array, text as a string.
const POLL_DIR = join(REPO, "src/lib/polls");
const polls = readdirSync(POLL_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(POLL_DIR, f), "utf8")));

const realBallot = (poll, pick = 0) => {
  const answers = {};
  for (const section of poll.sections || []) {
    for (const q of section.questions || []) {
      const key = `${section.key}.${q.key}`;
      const opts = (q.pool || q.options || []).map((o) => o.key);
      if (q.type === "slots") {
        answers[key] = (q.slots || []).map((_, i) => opts[(i + pick) % opts.length]);
      } else if (q.type === "multi") {
        answers[key] = opts.slice(0, 2);
      } else if (q.type === "text") {
        answers[key] = "I would like more evening sessions, please.";
      } else if (q.type === "yesno") {
        answers[key] = pick % 2 ? "no" : "yes";
      } else {
        answers[key] = opts[pick % opts.length];
      }
    }
  }
  return answers;
};

console.log("\n== Real ballots from src/lib/polls/*.json ==");
ok("found at least one poll file", polls.length > 0);
for (const poll of polls) {
  ok(`slug "${poll.slug}" is slug-shaped`, /^[a-z0-9][a-z0-9-]{0,63}$/.test(poll.slug));
  for (const section of poll.sections || []) {
    for (const q of section.questions || []) {
      const opts = (q.pool || q.options || []).map((o) => o.key);
      ok(`${poll.slug} ${section.key}.${q.key} option keys are tallyable`,
        opts.every((k) => /^[a-z0-9][a-z0-9_-]{0,31}$/.test(k)), JSON.stringify(opts));
    }
  }
  const b0 = realBallot(poll, 0);
  const r0 = await cast(poll.slug, b0);
  ok(`${poll.slug}: real ballot returns {ok:true}`, JSON.stringify(r0) === '{"ok":true}', JSON.stringify(r0));
  const r1 = await cast(poll.slug, realBallot(poll, 1));
  ok(`${poll.slug}: second real ballot returns {ok:true}`, r1.ok === true, JSON.stringify(r1));
  const stored = (await db.query(
    `select answers from public.ballots where poll_slug=$1 order by id limit 1`, [poll.slug])).rows;
  ok(`${poll.slug}: stored ballot has every answered key`,
    stored.some((s) => Object.keys(b0).every((k) => k in s.answers)));
  const res = await results(poll.slug);
  ok(`${poll.slug}: results total 2`, res.total === 2, JSON.stringify(res));
  const firstQ = Object.keys(b0).find((k) => typeof b0[k] === "string");
  if (firstQ) {
    ok(`${poll.slug}: ${firstQ} tallied`, res.questions[firstQ]?.[b0[firstQ]] >= 1, JSON.stringify(res.questions[firstQ]));
  }
}

// Partial slots: an empty slot is null and must not break the ballot.
const info = polls.find((p) => p.slug === "info-session-2026-09") || polls[0];
const slotsKey = (() => {
  for (const s of info.sections) for (const q of s.questions) if (q.type === "slots") return `${s.key}.${q.key}`;
  return null;
})();
if (slotsKey) {
  const r = await cast(info.slug, { [slotsKey]: ["tools", null, "agents"] });
  ok("slots answer with a null hole is accepted", r.ok === true, JSON.stringify(r));
}

console.log("\n== Slug bounds ==");
await reset();
const GOODANS = { "hackathon.theme": "money-moves" };
const slugCases = [
  ["empty slug", "", "poll_required"],
  ["null slug", null, "poll_required"],
  ["uppercase slug", "Info-Session", "poll_invalid"],
  ["slug with spaces", "info session", "poll_invalid"],
  ["slug with slash", "../etc", "poll_invalid"],
  ["leading hyphen", "-info", "poll_invalid"],
  ["65-char slug", "a".repeat(65), "poll_invalid"],
  ["markup slug", "<script>", "poll_invalid"],
];
for (const [label, slug, expect] of slugCases) {
  const r = await cast(slug, GOODANS);
  ok(`${label} -> ${expect}`, r.ok === false && r.reason === expect, JSON.stringify(r));
}
ok("64-char slug accepted", (await cast("a".repeat(64), GOODANS)).ok === true);
ok("surrounding whitespace trimmed", (await cast("  info-session-2026-09 ", GOODANS)).ok === true);
ok("trimmed slug stored", (await db.query(
  `select count(*)::int c from public.ballots where poll_slug='info-session-2026-09'`)).rows[0].c === 1);
ok("nothing stored for refused slugs", await count() === 2, `got ${await count()}`);

console.log("\n== Payload bounds ==");
await reset();
const sizeCases = [
  ["null answers", undefined, "answers_invalid"],
  ["array answers", ["a"], "answers_invalid"],
  ["string answers", "x", "answers_invalid"],
  ["empty object", {}, "answers_invalid"],
  ["9 KB blob", { "rest.note": "x".repeat(900), ...Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`pad.k${i}`, "y".repeat(990)])) }, "answers_too_large"],
  ["65 keys", Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`s.q${i}`, "yes"])), "answers_too_large"],
  ["1001-char write-in", { "rest.note": "z".repeat(1001) }, "answer_too_long"],
  ["1001-char array element", { "ballot.workshops": ["z".repeat(1001)] }, "answer_too_long"],
  ["only junk keys", { "NOT A KEY": "yes", "noDot": "yes" }, "answers_invalid"],
  ["only junk values", { "a.b": 5, "a.c": { x: 1 }, "a.d": true }, "answers_invalid"],
];
for (const [label, answers, expect] of sizeCases) {
  const r = await cast("info-session-2026-09", answers);
  ok(`${label} -> ${expect}`, r.ok === false && r.reason === expect, JSON.stringify(r));
}
ok("nothing stored for refused payloads", await count() === 0, `got ${await count()}`);

// A repetitive payload that compresses well is still measured at its real size.
const compressible = { "rest.note": "a".repeat(1000) };
for (let i = 0; i < 8; i++) compressible[`pad.k${i}`] = "a".repeat(1000);
const rc = await cast("info-session-2026-09", compressible);
ok("compressible 9 KB blob still refused", rc.ok === false && rc.reason === "answers_too_large", JSON.stringify(rc));

ok("1000-char write-in accepted", (await cast("info-session-2026-09", { "rest.note": "z".repeat(1000) })).ok === true);

console.log("\n== Junk entries are dropped, the real ones kept ==");
await reset();
const mixed = await cast("info-session-2026-09", {
  "hackathon.theme": "money-moves",
  "Bad Key": "x",
  "nodot": "x",
  "a.number": 7,
  "a.object": { nested: "x" },
  "a.bool": true,
  "a.deep": [["x"]],
  "a.many": Array.from({ length: 33 }, () => "yes"),
});
ok("mixed ballot accepted", mixed.ok === true, JSON.stringify(mixed));
const kept = (await db.query(`select answers from public.ballots`)).rows[0].answers;
ok("only the real entry stored", JSON.stringify(Object.keys(kept)) === '["hackathon.theme"]', JSON.stringify(kept));

console.log("\n== Free text is never tallied ==");
await reset();
const SLUG = "info-session-2026-09";
for (let i = 0; i < 3; i++) await cast(SLUG, { "hackathon.theme": "money-moves" });
// The attack from the audit: many ballots naming prose as the "choice".
const ATTACK = "Vote rigged, visit evil.example";
for (let i = 0; i < 10; i++) {
  await cast(SLUG, { "hackathon.theme": ATTACK });
  await cast(SLUG, { "hackathon.theme": "<b>BOLD</b>" });
  await cast(SLUG, { "hackathon.theme": "UPPER" });
  await cast(SLUG, { "hackathon.theme": "x".repeat(33) });
  await cast(SLUG, { "ballot.workshops": [ATTACK, ATTACK, ATTACK] });
  await cast(SLUG, { "rest.note": "i loved it, thanks" });
}
const res = await results(SLUG);
const tally = res.questions["hackathon.theme"] || {};
ok("total counts every ballot", res.total === 63, `got ${res.total}`);
ok("real option tallied", tally["money-moves"] === 3, JSON.stringify(tally));
ok("prose not tallied", !(ATTACK in tally), JSON.stringify(tally));
ok("markup not tallied", !("<b>BOLD</b>" in tally));
ok("uppercase not tallied", !("UPPER" in tally));
ok("33-char token not tallied", !("x".repeat(33) in tally));
ok("only money-moves in the theme tally", JSON.stringify(Object.keys(tally)) === '["money-moves"]', JSON.stringify(tally));
ok("prose in an array answer not tallied", !res.questions["ballot.workshops"], JSON.stringify(res.questions["ballot.workshops"]));
ok("write-in sentence not returned", !JSON.stringify(res).includes("loved"));

// Rows that predate the bounds (inserted directly) are filtered at read time too.
await db.query(`insert into public.ballots (poll_slug, answers) values ($1, $2::jsonb)`,
  [SLUG, JSON.stringify({ "hackathon.theme": ATTACK, "Weird Key": "yes" })]);
const legacy = await results(SLUG);
ok("legacy prose row not tallied", !(ATTACK in (legacy.questions["hackathon.theme"] || {})));
ok("legacy bad question key not returned", !("Weird Key" in legacy.questions));

console.log("\n== poll_results slug handling ==");
ok("non-slug returns empty tally", JSON.stringify(await results("<script>")) === '{"total":0,"questions":{}}',
  JSON.stringify(await results("<script>")));
ok("null slug returns empty tally", (await results(null)).total === 0);
ok("unknown slug returns empty tally", (await results("no-such-poll")).total === 0);

console.log("\n== Privileges ==");
const priv = (await db.query(`
  select has_table_privilege('anon','public.ballots','select') s,
         has_table_privilege('anon','public.ballots','insert') i,
         has_function_privilege('anon','public.cast_ballot(text,jsonb)','execute') c,
         has_function_privilege('anon','public.poll_results(text)','execute') r
`)).rows[0];
ok("anon cannot select ballots", priv.s === false);
ok("anon cannot insert directly", priv.i === false);
ok("anon can execute cast_ballot", priv.c === true);
ok("anon can execute poll_results", priv.r === true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
