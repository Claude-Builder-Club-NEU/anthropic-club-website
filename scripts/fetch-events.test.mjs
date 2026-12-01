/**
 * Tests for the ICS parser in fetch-events.mjs. Plain Node, no dependencies:
 *
 *   node scripts/fetch-events.test.mjs
 *
 * Importing the module does not fetch anything or write the generated file;
 * main() only runs when fetch-events.mjs is the script Node was started with.
 */

import assert from "node:assert/strict";
import { parseIcs } from "./fetch-events.mjs";

// A fixed "today" so the expansion window is deterministic.
const NOW = Date.parse("2026-11-30T12:00:00Z");

const cal = (...events) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n");
const vevent = (...lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
const parse = (...events) => parseIcs(cal(...events), { now: NOW });
const starts = (events) => events.map((e) => e.start);

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}\n     ${err.message.split("\n").join("\n     ")}`);
  }
}

test("UTC one-off is unchanged (same object, same bytes)", () => {
  const events = parse(
    vevent(
      "UID:7v2mcscc9je37siu2ksp2v8dqt@google.com",
      "SUMMARY:Info Session (6:00pm Slot)",
      "DTSTART:20260917T220000Z",
      "DTEND:20260917T230000Z",
      "LOCATION:Egan Research Center Room 440",
      "DESCRIPTION:https://luma.com/scu6pa6l\\nWhat the club is\\, what we build.",
      "STATUS:CONFIRMED"
    )
  );
  assert.equal(
    JSON.stringify(events),
    JSON.stringify([
      {
        id: "7v2mcscc9je37siu2ksp2v8dqt@google.com",
        title: "Info Session (6:00pm Slot)",
        start: "2026-09-17T22:00:00.000Z",
        end: "2026-09-17T23:00:00.000Z",
        location: "Egan Research Center Room 440",
        description: "What the club is, what we build.",
        rsvpUrl: "https://luma.com/scu6pa6l",
        url: null,
        allDay: false,
      },
    ])
  );
});

test("UTC one-off far outside the recurrence window is still kept", () => {
  // The window bounds recurring expansion only; one-offs behave as before.
  const [e] = parse(
    vevent("UID:old", "SUMMARY:Old", "DTSTART:20200101T180000Z", "DTEND:20200101T190000Z")
  );
  assert.equal(e.start, "2020-01-01T18:00:00.000Z");
});

test("TZID one-off in EDT (September, UTC-4)", () => {
  const [e] = parse(
    vevent(
      "UID:edt",
      "SUMMARY:EDT",
      "DTSTART;TZID=America/New_York:20260917T180000",
      "DTEND;TZID=America/New_York:20260917T190000"
    )
  );
  assert.equal(e.start, "2026-09-17T22:00:00.000Z");
  assert.equal(e.end, "2026-09-17T23:00:00.000Z");
  assert.equal(e.id, "edt");
});

test("TZID one-off in EST (December, UTC-5)", () => {
  const [e] = parse(
    vevent(
      "UID:est",
      "SUMMARY:EST",
      'DTSTART;TZID="America/New_York":20261203T180000',
      "DTEND;TZID=America/New_York:20261203T193000"
    )
  );
  assert.equal(e.start, "2026-12-03T23:00:00.000Z");
  assert.equal(e.end, "2026-12-04T00:30:00.000Z");
});

test("TZID in another zone converts from that zone", () => {
  const [e] = parse(
    vevent("UID:la", "SUMMARY:LA", "DTSTART;TZID=America/Los_Angeles:20261203T150000")
  );
  assert.equal(e.start, "2026-12-03T23:00:00.000Z");
});

test("floating time is read as America/New_York", () => {
  const [e] = parse(vevent("UID:f", "SUMMARY:Floating", "DTSTART:20260917T180000"));
  assert.equal(e.start, "2026-09-17T22:00:00.000Z");
});

test("weekly COUNT across the November DST change keeps 6:00pm local", () => {
  const events = parse(
    vevent(
      "UID:weekly@google.com",
      "SUMMARY:Weekly build night",
      "DTSTART;TZID=America/New_York:20261015T180000",
      "DTEND;TZID=America/New_York:20261015T190000",
      "RRULE:FREQ=WEEKLY;COUNT=4;BYDAY=TH"
    )
  );
  assert.deepEqual(starts(events), [
    "2026-10-15T22:00:00.000Z", // EDT
    "2026-10-22T22:00:00.000Z",
    "2026-10-29T22:00:00.000Z",
    "2026-11-05T23:00:00.000Z", // EST: still 6:00pm on the wall
  ]);
  assert.deepEqual(
    events.map((e) => e.end),
    [
      "2026-10-15T23:00:00.000Z",
      "2026-10-22T23:00:00.000Z",
      "2026-10-29T23:00:00.000Z",
      "2026-11-06T00:00:00.000Z",
    ]
  );
  assert.equal(events[0].id, "weekly@google.com_20261015T220000Z");
  assert.equal(events[3].id, "weekly@google.com_20261105T230000Z");
  assert.equal(new Set(events.map((e) => e.id)).size, 4);
  // Same shape as a one-off.
  assert.deepEqual(Object.keys(events[0]), [
    "id",
    "title",
    "start",
    "end",
    "location",
    "description",
    "rsvpUrl",
    "url",
    "allDay",
  ]);
  assert.ok(events.every((e) => e.title === "Weekly build night"));
});

test("weekly BYDAY with several days and INTERVAL=2", () => {
  const events = parse(
    vevent(
      "UID:tt",
      "SUMMARY:Tue/Thu",
      "DTSTART;TZID=America/New_York:20261201T180000",
      "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;COUNT=4"
    )
  );
  assert.deepEqual(starts(events), [
    "2026-12-01T23:00:00.000Z",
    "2026-12-03T23:00:00.000Z",
    "2026-12-15T23:00:00.000Z",
    "2026-12-17T23:00:00.000Z",
  ]);
});

test("UNTIL is inclusive and stops the series", () => {
  const events = parse(
    vevent(
      "UID:until",
      "SUMMARY:Until",
      "DTSTART;TZID=America/New_York:20261203T180000",
      "RRULE:FREQ=WEEKLY;UNTIL=20261217T230000Z"
    )
  );
  assert.deepEqual(starts(events), [
    "2026-12-03T23:00:00.000Z",
    "2026-12-10T23:00:00.000Z",
    "2026-12-17T23:00:00.000Z",
  ]);
  const shorter = parse(
    vevent(
      "UID:until2",
      "SUMMARY:Until",
      "DTSTART;TZID=America/New_York:20261203T180000",
      "RRULE:FREQ=WEEKLY;UNTIL=20261217T225959Z"
    )
  );
  assert.equal(shorter.length, 2);
});

test("EXDATE with TZID removes that occurrence (and still counts toward COUNT)", () => {
  const events = parse(
    vevent(
      "UID:ex",
      "SUMMARY:Ex",
      "DTSTART;TZID=America/New_York:20261201T180000",
      "DTEND;TZID=America/New_York:20261201T190000",
      "RRULE:FREQ=WEEKLY;COUNT=4",
      "EXDATE;TZID=America/New_York:20261208T180000"
    )
  );
  assert.deepEqual(starts(events), [
    "2026-12-01T23:00:00.000Z",
    "2026-12-15T23:00:00.000Z",
    "2026-12-22T23:00:00.000Z",
  ]);
});

test("EXDATE in UTC and comma lists", () => {
  const events = parse(
    vevent(
      "UID:ex2",
      "SUMMARY:Ex2",
      "DTSTART;TZID=America/New_York:20261201T180000",
      "RRULE:FREQ=DAILY;COUNT=5",
      "EXDATE:20261202T230000Z,20261204T230000Z"
    )
  );
  assert.deepEqual(starts(events), [
    "2026-12-01T23:00:00.000Z",
    "2026-12-03T23:00:00.000Z",
    "2026-12-05T23:00:00.000Z",
  ]);
});

test("RECURRENCE-ID override replaces one occurrence; a cancelled one removes it", () => {
  const events = parse(
    vevent(
      "UID:series@google.com",
      "SUMMARY:Workshop",
      "LOCATION:Snell 108",
      "DTSTART;TZID=America/New_York:20261202T180000",
      "DTEND;TZID=America/New_York:20261202T190000",
      "RRULE:FREQ=WEEKLY;COUNT=3"
    ),
    vevent(
      "UID:series@google.com",
      "RECURRENCE-ID;TZID=America/New_York:20261209T180000",
      "SUMMARY:Workshop (moved)",
      "LOCATION:Curry 340",
      "DTSTART;TZID=America/New_York:20261209T190000",
      "DTEND;TZID=America/New_York:20261209T200000"
    ),
    vevent(
      "UID:series@google.com",
      "RECURRENCE-ID;TZID=America/New_York:20261216T180000",
      "SUMMARY:Workshop",
      "DTSTART;TZID=America/New_York:20261216T180000",
      "STATUS:CANCELLED"
    )
  ).sort((a, b) => new Date(a.start) - new Date(b.start));

  assert.equal(events.length, 2);
  assert.equal(events[0].start, "2026-12-02T23:00:00.000Z");
  assert.equal(events[0].location, "Snell 108");
  assert.equal(events[1].title, "Workshop (moved)");
  assert.equal(events[1].start, "2026-12-10T00:00:00.000Z");
  assert.equal(events[1].end, "2026-12-10T01:00:00.000Z");
  assert.equal(events[1].location, "Curry 340");
  // The moved occurrence keeps the id of the slot it came from.
  assert.equal(events[1].id, "series@google.com_20261209T230000Z");
});

test("override with no DESCRIPTION falls back to the series text", () => {
  const events = parse(
    vevent(
      "UID:fb",
      "SUMMARY:Series",
      "DESCRIPTION:https://lu.ma/x\\nBring a laptop.",
      "DTSTART;TZID=America/New_York:20261202T180000",
      "RRULE:FREQ=WEEKLY;COUNT=2"
    ),
    vevent(
      "UID:fb",
      "RECURRENCE-ID;TZID=America/New_York:20261209T180000",
      "SUMMARY:Series",
      "DTSTART;TZID=America/New_York:20261209T170000"
    )
  );
  const moved = events.find((e) => e.id === "fb_20261209T230000Z");
  assert.equal(moved.start, "2026-12-09T22:00:00.000Z");
  assert.equal(moved.description, "Bring a laptop.");
  assert.equal(moved.rsvpUrl, "https://lu.ma/x");
});

test("cancelled master drops the whole series", () => {
  const events = parse(
    vevent(
      "UID:gone",
      "SUMMARY:Gone",
      "STATUS:CANCELLED",
      "DTSTART;TZID=America/New_York:20261202T180000",
      "RRULE:FREQ=WEEKLY;COUNT=3"
    )
  );
  assert.equal(events.length, 0);
});

test("all-day one-off is unchanged", () => {
  const [e] = parse(
    vevent(
      "UID:allday",
      "SUMMARY:Hackathon",
      "DTSTART;VALUE=DATE:20261205",
      "DTEND;VALUE=DATE:20261207"
    )
  );
  assert.equal(e.start, "2026-12-05T00:00:00.000Z");
  assert.equal(e.end, "2026-12-07T00:00:00.000Z");
  assert.equal(e.allDay, true);
  assert.equal(e.id, "allday");
});

test("all-day weekly series with an all-day EXDATE", () => {
  const events = parse(
    vevent(
      "UID:ad",
      "SUMMARY:Office hours day",
      "DTSTART;VALUE=DATE:20261204",
      "DTEND;VALUE=DATE:20261205",
      "RRULE:FREQ=WEEKLY;COUNT=3",
      "EXDATE;VALUE=DATE:20261211"
    )
  );
  assert.deepEqual(starts(events), ["2026-12-04T00:00:00.000Z", "2026-12-18T00:00:00.000Z"]);
  assert.equal(events[1].end, "2026-12-19T00:00:00.000Z");
  assert.equal(events[1].id, "ad_20261218");
  assert.ok(events.every((e) => e.allDay));
});

test("monthly: second Tuesday, and by month day", () => {
  const nth = parse(
    vevent(
      "UID:m1",
      "SUMMARY:Board",
      "DTSTART;TZID=America/New_York:20261208T180000",
      "RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=3"
    )
  );
  assert.deepEqual(starts(nth), [
    "2026-12-08T23:00:00.000Z",
    "2027-01-12T23:00:00.000Z",
    "2027-02-09T23:00:00.000Z",
  ]);
  const byDay = parse(
    vevent(
      "UID:m2",
      "SUMMARY:Dues",
      "DTSTART;TZID=America/New_York:20261231T120000",
      "RRULE:FREQ=MONTHLY;COUNT=3"
    )
  );
  // 31 Feb does not exist, so February is skipped (RFC 5545).
  assert.deepEqual(starts(byDay), [
    "2026-12-31T17:00:00.000Z",
    "2027-01-31T17:00:00.000Z",
    "2027-03-31T16:00:00.000Z", // after the March DST change: still noon local
  ]);
});

test("open-ended series is bounded to the window", () => {
  const events = parse(
    vevent(
      "UID:forever",
      "SUMMARY:Forever",
      "DTSTART;TZID=America/New_York:20200106T180000",
      "RRULE:FREQ=WEEKLY"
    )
  );
  const ts = events.map((e) => new Date(e.start).getTime());
  assert.ok(ts.length > 70 && ts.length < 80, `got ${ts.length}`);
  assert.ok(Math.min(...ts) >= NOW - 180 * 864e5);
  assert.ok(Math.max(...ts) <= NOW + 365 * 864e5);
  // Every occurrence still at 6:00pm New York time.
  const hours = new Set(
    events.map((e) =>
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(e.start))
    )
  );
  assert.deepEqual([...hours], ["6:00 PM"]);
});

test("unsupported RRULE falls back to a single occurrence on DTSTART", () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const events = parse(
      vevent(
        "UID:odd",
        "SUMMARY:Odd",
        "DTSTART;TZID=America/New_York:20261201T180000",
        "RRULE:FREQ=MONTHLY;BYDAY=TU;BYSETPOS=-1"
      )
    );
    assert.equal(events.length, 1);
    assert.equal(events[0].id, "odd");
    assert.equal(events[0].start, "2026-12-01T23:00:00.000Z");
  } finally {
    console.warn = originalWarn;
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
