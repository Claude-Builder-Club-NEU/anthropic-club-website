/**
 * card-completers.sql, executed against a real Postgres (PGlite).
 *
 *   npm run test:completers-db
 *
 * Checks: the file runs on top of schema.sql (twice), check_in() still works,
 * the fifth distinct stamp in a term writes one completer row, a sixth does not
 * add another, four stamps write nothing, a repeat check-in is not a new stamp,
 * the backfill picks up people who were already at five, and anon cannot read
 * the list.
 */
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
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
await db.exec(readFileSync(`${REPO}/supabase/schema.sql`, "utf8"));

// Six sessions in fall-2026, all with live codes; one in another term.
const codes = ["AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD", "EEEEEE", "FFFFFF"];
for (const [i, code] of codes.entries()) {
  await db.query(
    `insert into public.sessions (term, slot, title, starts_at, code, code_expires_at)
     values ('fall-2026', $1::smallint, $2, now() + make_interval(hours => $1::int), $3, now() + interval '1 day')`,
    [i + 1, `Session ${i + 1}`, code]
  );
}
await db.query(
  `insert into public.sessions (term, slot, title, starts_at, code, code_expires_at)
   values ('spring-2027', 1, 'Spring', now(), 'GGGGGG', now() + interval '1 day')`
);

const checkIn = async (code, name, email) =>
  (await db.query(`select public.check_in($1,$2,$3) as r`, [code, name, email])).rows[0].r;
const completers = async () =>
  (await db.query(`select * from public.card_completers order by email`)).rows;

// Backfill case: someone already at five before the file is run.
for (const code of codes.slice(0, 5)) await checkIn(code, "Early Bird", "early@northeastern.edu");

console.log("\n== Running card-completers.sql (twice) ==");
try {
  const sql = readFileSync(`${REPO}/supabase/card-completers.sql`, "utf8");
  await db.exec(sql);
  await db.exec(sql);
  ok("card-completers.sql runs, and runs again", true);
} catch (e) { console.log("  FAILED:", e.message); process.exit(1); }

let rows = await completers();
ok("backfill records someone already at five",
  rows.length === 1 && rows[0].email === "early@northeastern.edu" && rows[0].name === "Early Bird",
  JSON.stringify(rows));

// Four stamps plus one in another term: not a completer.
for (const code of codes.slice(0, 4)) await checkIn(code, "Maya R", "maya@northeastern.edu");
await checkIn("GGGGGG", "Maya R", "maya@northeastern.edu");
rows = await completers();
ok("four stamps in a term does not complete", !rows.some((r) => r.email === "maya@northeastern.edu"));

// Repeat check-in to the same session is not a fifth stamp.
const r = await checkIn("DDDDDD", "Maya R", "maya@northeastern.edu");
ok("check_in still returns ok", r.ok === true, JSON.stringify(r));
rows = await completers();
ok("a repeat check-in does not complete", !rows.some((r) => r.email === "maya@northeastern.edu"));

// Fifth distinct session completes, with that session recorded.
await checkIn("EEEEEE", "Maya Rodriguez", "Maya@Northeastern.edu ");
rows = (await completers()).filter((r) => r.email === "maya@northeastern.edu");
const fifth = (await db.query(`select id from public.sessions where code='EEEEEE'`)).rows[0].id;
ok("fifth stamp writes one completer row",
  rows.length === 1 && rows[0].term === "fall-2026" && rows[0].stamps === 5, JSON.stringify(rows));
ok("row keeps the name given on the fifth check-in", rows[0]?.name === "Maya Rodriguez");
ok("row records the session that completed the card", rows[0]?.completed_session_id === fifth);

// Sixth stamp adds nothing.
await checkIn("FFFFFF", "Someone Else", "maya@northeastern.edu");
rows = (await completers()).filter((r) => r.email === "maya@northeastern.edu");
ok("sixth stamp does not add or change the row", rows.length === 1 && rows[0].name === "Maya Rodriguez");

// Officer-added check-ins count too (trigger is on the table, not in check_in).
for (const code of codes.slice(0, 4)) await checkIn(code, "Sam K", "sam@northeastern.edu");
await db.query(
  `insert into public.checkins (session_id, email, name, source)
   select id, 'sam@northeastern.edu', 'Sam K', 'officer' from public.sessions where code='EEEEEE'`
);
rows = (await completers()).filter((r) => r.email === "sam@northeastern.edu");
ok("an officer-added fifth stamp completes", rows.length === 1);

// anon cannot read the list.
let denied = false;
try {
  await db.exec(`set role anon; select * from public.card_completers;`);
} catch { denied = true; }
await db.exec(`reset role;`);
ok("anon cannot read card_completers", denied);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
