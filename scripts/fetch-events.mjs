/**
 * Build-time calendar fetch.
 *
 * Reads the club's public Google Calendar ICS feed and writes
 * src/lib/events.generated.json. Runs before every build (see package.json
 * "prebuild"), so a Netlify scheduled rebuild is what keeps the site fresh.
 *
 * NO CONFIGURATION IS REQUIRED. The calendar address falls back to CALENDAR_ID
 * in src/lib/links.js, which is committed, so a fresh deploy builds with events
 * out of the box. Set GCAL_ID in the environment only to point a build at a
 * different calendar.
 *
 * Deliberate choices:
 * - ICS, not the REST API, so there is no API key to leak or restrict.
 * - Runs at build time only. Nothing calls Google from the browser.
 * - A failed fetch never fails the build; it writes an empty array and warns.
 *   A calendar outage should not take the site down.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CALENDAR_ID } from "../src/lib/links.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../src/lib/events.generated.json");

/**
 * Load .env for local runs.
 *
 * This script runs under plain Node as a prebuild step, not through Vite, so it
 * never saw the .env file that .env.example tells you to create. Setting
 * GCAL_ID there did nothing and the script reported "GCAL_ID not set", which
 * made it impossible to test the calendar locally without exporting the
 * variable by hand.
 *
 * A real environment variable always wins, so Netlify's build environment is
 * unaffected by anything in a local file.
 */
function loadDotEnv() {
  const file = resolve(__dirname, "../.env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/i);
    if (!m) continue;
    const key = m[1];
    if (process.env[key] !== undefined) continue;
    process.env[key] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

loadDotEnv();

/**
 * Calendar address, resolved in order of precedence:
 *
 *   1. GCAL_ID in the real environment  (Netlify build variable)
 *   2. GCAL_ID in a local .env          (a developer's machine)
 *   3. CALENDAR_ID committed in src/lib/links.js
 *
 * Step 3 is what lets a deploy work with no build configuration at all. The
 * calendar address is not a secret: it is the public identifier of a publicly
 * shared calendar, it is already committed as CALENDAR_ID because the site
 * builds human-facing links from it, and it authorises nothing. Requiring it to
 * be set a second time in a dashboard only creates a way for the deployed site
 * to silently build with no events while local builds have them.
 *
 * The first two still win, so pointing a branch deploy at a different calendar
 * remains a one-variable change.
 */
const GCAL_ID = process.env.GCAL_ID || CALENDAR_ID || "";
const HORIZON_DAYS = 400;

function write(events, note) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(events, null, 2) + "\n");
  console.log(`[events] wrote ${events.length} event(s) — ${note}`);
}

/**
 * A failed fetch must never overwrite good data with an empty array.
 *
 * This used to write `[]` on any failure, reasoning that a calendar outage
 * should not fail the build. That is right, but writing an empty array is the
 * wrong way to achieve it, and it becomes actively dangerous once a scheduled
 * job runs this on a timer: one network blip or one Google rate-limit would
 * commit an empty file and wipe every event off the live site until somebody
 * noticed.
 *
 * Leaving the previously generated file alone satisfies the original goal, the
 * build still succeeds, and a transient failure now changes nothing at all,
 * which means the refresh workflow sees no diff and does not deploy.
 *
 * The empty array is still written when there is genuinely nothing to keep, so
 * a first run against an unreachable calendar still produces a valid build.
 */
function keepExisting(reason) {
  if (existsSync(OUT)) {
    let count = "existing";
    try {
      count = JSON.parse(readFileSync(OUT, "utf8")).length;
    } catch {
      /* unreadable, but still better than clobbering it */
    }
    console.warn(`[events] ${reason} — keeping the ${count} event(s) already generated`);
    return;
  }
  write([], `${reason} — nothing previously generated, shipping empty state`);
}

/** Unfold RFC 5545 line continuations (a leading space continues the line). */
function unfold(ics) {
  return ics.replace(/\r?\n[ \t]/g, "");
}

function decode(value) {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

/**
 * Split a Google Calendar description into an RSVP link and prose.
 *
 * The club writes the entry description as the RSVP link followed by the blurb:
 *
 *   https://lu.ma/claude-info-session
 *   What the club is, what we build, and how to get involved. Open to all.
 *
 * The link drives the "RSVP on Luma" button and is never shown as text; the
 * prose after it becomes the description line. Descriptions typed in the Google
 * Calendar web UI often arrive as HTML rather than plain text, with the URL
 * wrapped in an anchor, so tags and entities are stripped first.
 *
 * If there is nothing after the link, the text *before* it is used instead
 * (minus the link and any "RSVP:" style label). Losing a blurb because someone
 * put it above the link would be a silly way to fail.
 */
const URL_RE = /https?:\/\/[^\s<>"')\]]+/;

/**
 * Only http and https survive into a link.
 *
 * Everything on this page ultimately comes from a Google Calendar entry, which
 * is data this codebase does not control: the calendar is edited by whoever
 * holds that account, and an ICS feed is fetched over the network. An entry
 * whose URL property read `javascript:...` would otherwise be written straight
 * into an anchor's href and become script execution on click.
 *
 * The description parser already constrains its own match to http(s) by regex.
 * This is the gate for the ICS URL property, which has no such constraint, and
 * a second check on anything else that reaches an href.
 */
function safeUrl(value) {
  if (!value) return null;
  let parsed;
  try {
    parsed = new URL(String(value).trim());
  } catch {
    return null;
  }
  return parsed.protocol === "http:" || parsed.protocol === "https:"
    ? parsed.href
    : null;
}

function stripHtml(s) {
  return s
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'");
}

const tidy = (s) =>
  s
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n")
    .trim();

/**
 * A location, or null if what the calendar holds is a placeholder.
 *
 * FOUND IN PRODUCTION: the 17 September info session carried the literal string
 * "[No Location Yet]" in its LOCATION field, typed in by whoever created the
 * entry, and the site printed it verbatim. It reached the event tiles, the
 * homepage list, the calendar popover, and schema.org structured data, where it
 * published a Place whose name really was "[No Location Yet]".
 *
 * Every consumer already renders nothing when `location` is null, so nulling it
 * once here fixes all of them and no component needs to know about placeholders.
 * A missing Where row reads as "not announced". A row reading "[No Location
 * Yet]" reads as a broken website, on the page a prospective member sees first.
 *
 * The match is deliberately narrow. Only a WHOLE value that is bracketed, or is
 * exactly one of the standard placeholder tokens, is dropped. A real location
 * that merely contains brackets, like "Snell 108 (Zoom link in the invite)",
 * has to survive, so this cannot be a substring test.
 *
 * This does not invent a location. Fixing the calendar entry is the real fix
 * and it belongs to whoever owns the calendar; the site has no write path to it
 * on purpose.
 */
export function placeOrNull(raw) {
  const clean = (raw || "").trim();
  if (!clean) return null;
  if (/^[[(<].*[\])>]$/.test(clean)) return null;
  if (/^(tba|tbd|tbc|n\/a|na|none|no location( yet)?|unknown)$/i.test(clean)) {
    return null;
  }
  return clean;
}

export function parseDescription(raw) {
  if (!raw) return { description: null, rsvpUrl: null };

  const text = stripHtml(raw);
  const match = text.match(URL_RE);

  if (!match) return { description: tidy(text) || null, rsvpUrl: null };

  const rsvpUrl = match[0].replace(/[.,;]+$/, "");
  const after = tidy(text.slice(match.index + match[0].length));
  if (after) return { description: after, rsvpUrl };

  const before = tidy(text.slice(0, match.index))
    .replace(/^(rsvp|register|sign\s*up)\s*[:\-–—]?\s*/i, "")
    .trim();

  return { description: before || null, rsvpUrl };
}

/* ------------------------------------------------------------------------ *
 * Times and time zones
 *
 * FOUND IN AUDIT: this used to treat every time without a trailing Z as UTC.
 * One-off events Google exports in UTC were right, but a recurring event is
 * written as DTSTART;TZID=America/New_York:20261105T180000, local wall time,
 * and that was shown four or five hours off. Times are now handled as a "wall
 * clock" (the digits as written, held as if they were UTC) plus the zone they
 * belong to, and converted to a real instant only at the end.
 *
 * Only Node built-ins: the zone maths uses Intl, which ships the IANA database.
 * ------------------------------------------------------------------------ */

const DAY_MS = 864e5;

/** The club's zone. Floating times (no Z, no TZID) are read in it. */
export const DEFAULT_TZ = "America/New_York";

const fmtCache = new Map();
function zoneFormatter(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(
      tz,
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );
  }
  return fmtCache.get(tz);
}

/** An IANA zone Intl accepts, else the club's zone (with a warning). */
function resolveZone(raw) {
  const tz = (raw || "").replace(/^"|"$/g, "").trim();
  if (!tz) return DEFAULT_TZ;
  if (/^(utc|gmt|z)$/i.test(tz)) return "UTC";
  try {
    zoneFormatter(tz);
    return tz;
  } catch {
    console.warn(`[events] unknown TZID "${tz}", reading it as ${DEFAULT_TZ}`);
    return DEFAULT_TZ;
  }
}

/** Offset of `tz` from UTC at instant `utcMs`, in ms (EDT is -4h). */
function zoneOffset(utcMs, tz) {
  const p = {};
  for (const { type, value } of zoneFormatter(tz).formatToParts(new Date(utcMs))) {
    p[type] = value;
  }
  const asUtc = Date.UTC(
    +p.year,
    +p.month - 1,
    +p.day,
    +p.hour % 24,
    +p.minute,
    +p.second
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Wall-clock time in `tz` -> UTC instant. Two passes settle the offset on the
 * correct side of a DST change; a wall time inside the spring-forward gap lands
 * an hour off, which no real meeting is scheduled into.
 */
export function wallToUtc(wallMs, tz) {
  if (tz === "UTC") return wallMs;
  const first = wallMs - zoneOffset(wallMs, tz);
  return wallMs - zoneOffset(first, tz);
}

/**
 * Parse one date or date-time value.
 *   "20260901T183000Z"                -> UTC
 *   "20261105T180000" + TZID=zone     -> wall time in that zone
 *   "20261105T180000" (floating)      -> wall time in DEFAULT_TZ
 *   "20260901" (or VALUE=DATE)        -> date only
 * Returns { wall, tz, date } or null. `wall` is the digits as if UTC.
 */
function parseDt(raw, params = "", isDate = false) {
  const value = (raw || "").trim();
  if (!value) return null;
  if (isDate || /^\d{8}$/.test(value)) {
    const d = value.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!d) return null;
    return { wall: Date.UTC(+d[1], +d[2] - 1, +d[3]), tz: "UTC", date: true };
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  if (Number.isNaN(wall)) return null;
  if (z) return { wall, tz: "UTC", date: false };
  const tzid = /;TZID=("[^"]*"|[^;:]*)/i.exec(params);
  return { wall, tz: resolveZone(tzid ? tzid[1] : DEFAULT_TZ), date: false };
}

/**
 * The instant a parsed value stands for. Dates stay as UTC midnight of that
 * date, which is how all-day events have always been written to the JSON.
 */
function instant(dt) {
  return dt.date ? dt.wall : wallToUtc(dt.wall, dt.tz);
}

const isoOf = (ms) => new Date(ms).toISOString();

/** "20261105T230000Z" for timed, "20261105" for all-day: the occurrence id tail. */
function stamp(ms, date) {
  const iso = isoOf(ms).replace(/[-:]/g, "");
  return date ? iso.slice(0, 8) : iso.slice(0, 15) + "Z";
}

/* ------------------------------------------------------------------------ *
 * Recurrence (RRULE)
 *
 * FOUND IN AUDIT: RRULE was ignored, so a weekly meeting appeared once, on
 * its first date. Supported, which covers what Google Calendar writes for the
 * repeat options in its UI:
 *
 *   FREQ=DAILY    INTERVAL, COUNT, UNTIL, BYDAY (as a weekday filter)
 *   FREQ=WEEKLY   INTERVAL, COUNT, UNTIL, BYDAY, WKST
 *   FREQ=MONTHLY  INTERVAL, COUNT, UNTIL, BYMONTHDAY, or BYDAY with an ordinal
 *                 ("2TU" second Tuesday, "-1FR" last Friday)
 *   FREQ=YEARLY   INTERVAL, COUNT, UNTIL, same month and day as DTSTART
 *   EXDATE (any TZID or VALUE=DATE), RECURRENCE-ID overrides and cancellations
 *
 * Anything else (BYSETPOS, BYMONTH, BYHOUR, HOURLY, RDATE, ...) is not
 * expanded: the event is shown once, on DTSTART, as it was before, with a
 * warning in the build log.
 *
 * Expansion happens on the wall clock and each occurrence is converted on its
 * own, so a 6:00pm meeting stays at 6:00pm local after the November change.
 * ------------------------------------------------------------------------ */

const WINDOW_BACK_DAYS = 180;
const WINDOW_AHEAD_DAYS = 365;
/** Most occurrences one series can contribute to the JSON. */
const MAX_OCCURRENCES = 400;
/** Most candidate dates generated for one series, inside or outside the window. */
const MAX_ITERATIONS = 20000;

const WEEKDAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const SUPPORTED_PARTS = new Set([
  "FREQ",
  "INTERVAL",
  "COUNT",
  "UNTIL",
  "BYDAY",
  "BYMONTHDAY",
  "WKST",
]);

/** Parse an RRULE value, or return null if it uses something unsupported. */
function parseRrule(value) {
  const rule = {};
  for (const part of value.trim().split(";")) {
    if (!part) continue;
    const [k, v = ""] = part.split("=");
    rule[k.toUpperCase()] = v.trim();
  }
  const freq = (rule.FREQ || "").toUpperCase();
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  if (Object.keys(rule).some((k) => !SUPPORTED_PARTS.has(k))) return null;

  const interval = Math.max(1, parseInt(rule.INTERVAL || "1", 10) || 1);
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : null;
  if (rule.COUNT && !(count > 0)) return null;

  let byday = null;
  if (rule.BYDAY) {
    byday = [];
    for (const tok of rule.BYDAY.toUpperCase().split(",")) {
      const m = tok.trim().match(/^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/);
      if (!m) return null;
      byday.push({ n: m[1] ? parseInt(m[1], 10) : 0, day: WEEKDAYS[m[2]] });
    }
    // Ordinals only mean something monthly; plain days are fine elsewhere.
    if (freq !== "MONTHLY" && byday.some((b) => b.n !== 0)) return null;
    if (freq === "YEARLY") return null;
  }

  let bymonthday = null;
  if (rule.BYMONTHDAY) {
    if (freq !== "MONTHLY" || byday) return null;
    bymonthday = rule.BYMONTHDAY.split(",").map((s) => parseInt(s, 10));
    if (bymonthday.some((n) => !n || Math.abs(n) > 31)) return null;
  }

  const wkst = rule.WKST ? WEEKDAYS[rule.WKST.toUpperCase()] : WEEKDAYS.MO;
  if (wkst === undefined) return null;

  return { freq, interval, count, until: rule.UNTIL || null, byday, bymonthday, wkst };
}

const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/**
 * Candidate wall-clock starts for a rule, in order, from DTSTART onward.
 * Stops once a whole period begins after `limitWall`.
 */
function* candidates(rule, startWall, limitWall) {
  const s = new Date(startWall);
  const midnight = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
  const tod = startWall - midnight;
  const plainDays = rule.byday ? rule.byday.map((b) => b.day) : null;

  if (rule.freq === "DAILY") {
    for (let t = startWall; t <= limitWall; t += rule.interval * DAY_MS) {
      if (!plainDays || plainDays.includes(new Date(t).getUTCDay())) yield t;
    }
    return;
  }

  if (rule.freq === "WEEKLY") {
    const rel = (d) => (d - rule.wkst + 7) % 7;
    const days = [...new Set(plainDays || [s.getUTCDay()])].sort(
      (a, b) => rel(a) - rel(b)
    );
    const weekStart = midnight - rel(s.getUTCDay()) * DAY_MS;
    for (let w = weekStart; w <= limitWall; w += rule.interval * 7 * DAY_MS) {
      for (const d of days) {
        const t = w + rel(d) * DAY_MS + tod;
        if (t >= startWall) yield t;
      }
    }
    return;
  }

  if (rule.freq === "MONTHLY") {
    for (let i = 0; ; i += rule.interval) {
      const y = s.getUTCFullYear() + Math.floor((s.getUTCMonth() + i) / 12);
      const mo = (s.getUTCMonth() + i) % 12;
      if (Date.UTC(y, mo, 1) > limitWall) return;
      const dim = daysInMonth(y, mo);
      const days = [];
      if (rule.byday) {
        for (const { n, day } of rule.byday) {
          const first = (day - new Date(Date.UTC(y, mo, 1)).getUTCDay() + 7) % 7 + 1;
          const all = [];
          for (let d = first; d <= dim; d += 7) all.push(d);
          if (n === 0) days.push(...all);
          else if (n > 0 && all[n - 1]) days.push(all[n - 1]);
          else if (n < 0 && all[all.length + n]) days.push(all[all.length + n]);
        }
      } else {
        for (const n of rule.bymonthday || [s.getUTCDate()]) {
          const d = n > 0 ? n : dim + n + 1;
          // A 31st in a 30-day month is skipped, per RFC 5545.
          if (d >= 1 && d <= dim) days.push(d);
        }
      }
      for (const d of [...new Set(days)].sort((a, b) => a - b)) {
        const t = Date.UTC(y, mo, d) + tod;
        if (t >= startWall) yield t;
      }
    }
  }

  if (rule.freq === "YEARLY") {
    for (let i = 0; ; i += rule.interval) {
      const y = s.getUTCFullYear() + i;
      if (Date.UTC(y, 0, 1) > limitWall) return;
      // 29 February only exists in leap years; other years are skipped.
      if (s.getUTCDate() > daysInMonth(y, s.getUTCMonth())) continue;
      yield Date.UTC(y, s.getUTCMonth(), s.getUTCDate()) + tod;
    }
  }
}

/* ------------------------------------------------------------------------ *
 * VEVENT parsing
 * ------------------------------------------------------------------------ */

function readBlock(body) {
  const get = (key) => {
    const re = new RegExp(`^${key}(;[^:]*)?:(.*)$`, "m");
    const m = body.match(re);
    return m ? { params: m[1] || "", value: m[2] } : null;
  };
  const getAll = (key) => {
    const re = new RegExp(`^${key}(;[^:]*)?:(.*)$`, "gm");
    return [...body.matchAll(re)].map((m) => ({ params: m[1] || "", value: m[2] }));
  };
  return { get, getAll };
}

const isCancelled = (b) => {
  const status = b.get("STATUS");
  return Boolean(status && /CANCELLED/i.test(status.value));
};

/**
 * Build the output object for one VEVENT, optionally shifted to another
 * occurrence. `fallback` supplies text fields an override leaves out. The
 * object's shape is the one the site has always read; do not add keys.
 */
function buildEvent(b, { id, startMs, endMs, fallback } = {}) {
  const pick = (key) => b.get(key) || (fallback ? fallback.get(key) : null);

  const summary = pick("SUMMARY");
  if (!summary) return null;

  const dtstart = b.get("DTSTART");
  const dtend = b.get("DTEND");
  if (!dtstart) return null;

  const allDay = /VALUE=DATE(?!-TIME)/.test(dtstart.params);
  let start, end;
  if (startMs !== undefined) {
    start = isoOf(startMs);
    end = endMs === null || endMs === undefined ? null : isoOf(endMs);
  } else {
    const s = parseDt(dtstart.value, dtstart.params, allDay);
    if (!s) return null;
    start = isoOf(instant(s));
    const e = dtend ? parseDt(dtend.value, dtend.params, allDay) : null;
    end = e ? isoOf(instant(e)) : null;
  }

  const uid = b.get("UID");
  const loc = pick("LOCATION");
  const desc = pick("DESCRIPTION");
  const url = pick("URL");

  const { description, rsvpUrl } = parseDescription(
    desc ? decode(desc.value) : ""
  );

  return {
    id: id || (uid ? decode(uid.value) : `${start}-${decode(summary.value)}`),
    title: decode(summary.value),
    start,
    end,
    location: placeOrNull(loc ? decode(loc.value) : null),
    description,
    // The RSVP link parsed out of the description. Falls back to the entry's
    // own URL property, which Google sets for events created with one.
    rsvpUrl: safeUrl(rsvpUrl) || safeUrl(url ? decode(url.value) : null),
    url: safeUrl(url ? decode(url.value) : null),
    allDay,
  };
}

/** The occurrence a RECURRENCE-ID or EXDATE value names, as an instant key. */
function occurrenceKeys(prop) {
  const isDate = /VALUE=DATE(?!-TIME)/.test(prop.params);
  return prop.value
    .split(",")
    .map((v) => parseDt(v, prop.params, isDate))
    .filter(Boolean)
    .map(instant);
}

/** Expand one recurring master into its occurrences inside the window. */
function expandSeries(b, rule, overrides, window) {
  const dtstart = b.get("DTSTART");
  const dtend = b.get("DTEND");
  const allDay = /VALUE=DATE(?!-TIME)/.test(dtstart.params);
  const s = parseDt(dtstart.value, dtstart.params, allDay);
  if (!s) return [];
  const e = dtend ? parseDt(dtend.value, dtend.params, allDay) : null;
  // Duration on the wall clock, so a 6-7pm meeting stays 6-7pm across DST.
  const wallLength = e ? (e.date === s.date && e.tz === s.tz ? e.wall - s.wall : null) : null;
  const realLength = e ? instant(e) - instant(s) : null;

  const uidProp = b.get("UID");
  const uid = uidProp ? decode(uidProp.value) : null;

  let untilOk = () => true;
  if (rule.until) {
    const u = parseDt(rule.until, "", /^\d{8}$/.test(rule.until));
    if (u && u.date) untilOk = (wall) => wall < u.wall + DAY_MS;
    else if (u && /Z$/i.test(rule.until)) untilOk = (_w, utc) => utc <= u.wall;
    else if (u) untilOk = (wall) => wall <= u.wall;
  }

  const excluded = new Set(b.getAll("EXDATE").flatMap(occurrenceKeys));

  // The wall clock never runs more than a day from UTC, so two days of slack
  // past the window end is enough to stop generating.
  const limitWall = window.end + 2 * DAY_MS;
  const out = [];
  let generated = 0;
  let produced = 0;

  for (const wall of candidates(rule, s.wall, limitWall)) {
    if (++generated > MAX_ITERATIONS) {
      console.warn(`[events] stopped expanding ${uid} after ${MAX_ITERATIONS} dates`);
      break;
    }
    const startMs = s.date ? wall : wallToUtc(wall, s.tz);
    if (!untilOk(wall, startMs)) break;
    // COUNT counts every occurrence the rule makes, excluded ones included.
    if (rule.count !== null && ++produced > rule.count) break;
    if (startMs > window.end) break;

    if (excluded.has(startMs)) continue;
    if (startMs < window.start) continue;

    const id = uid ? `${uid}_${stamp(startMs, s.date)}` : undefined;
    const override = overrides ? overrides.get(startMs) : null;
    if (override) {
      // Emitted with the overrides below, or dropped if it was cancelled.
      override.matched = true;
      continue;
    }

    let endMs = null;
    if (wallLength !== null) {
      endMs = s.date ? wall + wallLength : wallToUtc(wall + wallLength, s.tz);
    } else if (realLength !== null) {
      endMs = startMs + realLength;
    }
    const ev = buildEvent(b, { id, startMs, endMs });
    if (ev) out.push(ev);
    if (out.length >= MAX_OCCURRENCES) {
      console.warn(`[events] capped ${uid} at ${MAX_OCCURRENCES} occurrences`);
      break;
    }
  }
  return out;
}

/**
 * ICS text -> event objects.
 *
 * One-off events come out exactly as they always have (id is the UID). A
 * recurring event becomes one object per occurrence between WINDOW_BACK_DAYS
 * before `now` and WINDOW_AHEAD_DAYS after it, each with the id
 * "<uid>_<occurrence start>" ("..._20261105T230000Z", or "..._20261105" for
 * all-day), the same shape Google uses for instance ids. A moved occurrence
 * keeps the id of the slot it was moved from, so it stays stable.
 */
export function parseIcs(ics, { now = Date.now() } = {}) {
  const window = {
    start: now - WINDOW_BACK_DAYS * DAY_MS,
    end: now + WINDOW_AHEAD_DAYS * DAY_MS,
  };
  const blocks = unfold(ics)
    .split("BEGIN:VEVENT")
    .slice(1)
    .map((block) => readBlock(block.split("END:VEVENT")[0]));

  // RECURRENCE-ID blocks replace one occurrence of the series with the same UID.
  const overridesByUid = new Map();
  for (const b of blocks) {
    const rid = b.get("RECURRENCE-ID");
    if (!rid) continue;
    const uidProp = b.get("UID");
    const uid = uidProp ? decode(uidProp.value) : "";
    const [key] = occurrenceKeys(rid);
    if (key === undefined) continue;
    const isDate = /VALUE=DATE(?!-TIME)/.test(rid.params);
    if (!overridesByUid.has(uid)) overridesByUid.set(uid, new Map());
    overridesByUid.get(uid).set(key, { block: b, key, isDate, matched: false });
  }

  const events = [];
  const masters = new Map();

  for (const b of blocks) {
    if (b.get("RECURRENCE-ID")) continue;

    // Skip cancelled entries rather than showing them.
    if (isCancelled(b)) {
      const uidProp = b.get("UID");
      if (uidProp) masters.set(decode(uidProp.value), { block: b, cancelled: true });
      continue;
    }

    const rrule = b.get("RRULE");
    if (!rrule) {
      const ev = buildEvent(b);
      if (ev) events.push(ev);
      continue;
    }

    const uidProp = b.get("UID");
    const uid = uidProp ? decode(uidProp.value) : "";
    masters.set(uid, { block: b, cancelled: false });

    const rule = parseRrule(rrule.value);
    if (!rule) {
      console.warn(
        `[events] RRULE "${rrule.value.trim()}" not supported; showing ${uid} once`
      );
      const ev = buildEvent(b);
      if (ev) events.push(ev);
      continue;
    }
    events.push(...expandSeries(b, rule, overridesByUid.get(uid), window));
  }

  // Overrides: a cancelled one just removes its occurrence (already skipped
  // above). Others replace it, keeping the original slot's id.
  for (const [uid, overrides] of overridesByUid) {
    const master = masters.get(uid);
    if (master && master.cancelled) continue;
    for (const o of overrides.values()) {
      if (isCancelled(o.block)) continue;
      const ev = buildEvent(o.block, {
        id: `${uid}_${stamp(o.key, o.isDate)}`,
        fallback: master ? master.block : null,
      });
      if (!ev) continue;
      const t = new Date(ev.start).getTime();
      if (!o.matched && (t < window.start || t > window.end)) continue;
      events.push(ev);
    }
  }
  return events;
}

async function main() {
  if (!GCAL_ID) {
    // Never clobber a good file with an empty one on a local build.
    if (existsSync(OUT)) {
      console.log("[events] GCAL_ID not set — keeping existing generated file");
      return;
    }
    write([], "GCAL_ID not set (expected until the calendar is created)");
    return;
  }

  const url = `https://calendar.google.com/calendar/ical/${encodeURIComponent(
    GCAL_ID
  )}/public/basic.ics`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      keepExisting(`calendar responded ${res.status} — check it is public`);
      return;
    }
    const horizon = Date.now() + HORIZON_DAYS * 864e5;
    const events = parseIcs(await res.text())
      .filter((e) => new Date(e.start).getTime() < horizon)
      .sort((a, b) => new Date(a.start) - new Date(b.start));
    write(events, `fetched from ${GCAL_ID}`);
  } catch (err) {
    keepExisting(`fetch failed (${err.message})`);
  }
}

/* Only fetch when run as a script. This module also exports parseIcs and
   parseDescription, and importing them to test (scripts/fetch-events.test.mjs)
   should not hit the network or rewrite the generated file. */
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  main();
}
