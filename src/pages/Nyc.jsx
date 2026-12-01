import { useMemo } from "react";
import { Link } from "react-router-dom";
import CityScene from "../components/CityScene";
import EventTile from "../components/EventTile";
import { upcoming, isNyc, statusOf, useEventClock } from "../lib/events";
import { NYC_INSTAGRAM, NYC_JOIN_PATH } from "../lib/links";

// "See NYC events" glides down to the events row instead of jumping. People
// who ask for reduced motion still get the instant jump.
const scrollToEvents = (e) => {
  const target = document.getElementById("nyc-events-heading");
  if (!target) return;
  e.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  window.history.replaceState(null, "", "#nyc-events-heading");
};

const TEXT_LINK = "text-link";

const STEPS = [
  {
    title: "Fill out the interest form",
    body: "Five questions, about thirty seconds. This is how you get on the NYC list.",
  },
  {
    title: "Come to the interest meeting",
    body: "In December or January, whichever most of you pick on the form. We'll email you the invite.",
  },
  {
    title: "First sessions",
    body: "We plan the first workshops around the days you told us work best.",
  },
  {
    title: "Build all semester",
    body: "Workshops, build nights and hackathons, at the NYC campus.",
  },
];

/**
 * NYC campus hub. Mode: Persuade, for a student at Northeastern's New York
 * campus who has just heard the club exists.
 *
 * Built entirely from the homepage's parts so it reads as the same site: a
 * paper hero with the NYC dusk scene beside the headline, the two-column text
 * section, four short steps, the events row, and a plain closing section.
 * One button style throughout.
 *
 * Events are the club calendar filtered with isNyc(), so an entry shows up
 * here on the next hourly rebuild once it has "NYC" in its title. Nothing is
 * hardcoded: with no NYC events the row says so.
 */
const Nyc = () => {
  const now = useEventClock();
  const events = useMemo(() => upcoming(now).filter(isNyc), [now]);
  const featured = events.slice(0, 3);
  // Same rule as the events page: the inverted tile goes to the first event
  // that still has room, never to a full one.
  const leadIndex = featured.findIndex((e) => !statusOf(e).full);
  const fillSpan = 3 - featured.length;

  return (
    <>
      {/* Hero: headline on the left, the skyline on the right. */}
      <section
        aria-labelledby="nyc-hub-heading"
        className="mx-auto w-full max-w-6xl px-6 pb-16 pt-12 sm:px-10 sm:pb-24 sm:pt-16 lg:px-16"
      >
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <h1
              id="nyc-hub-heading"
              className="font-display text-ink"
              style={{
                fontSize: "clamp(2.5rem, 1.5rem + 3.6vw, 4rem)",
                lineHeight: 1.05,
                letterSpacing: "-0.03em",
              }}
            >
              Now building in New York City.
            </h1>
            <p
              className="lead mt-6"
              style={{ maxWidth: "var(--measure-tight)" }}
            >
              Northeastern&apos;s Claude Builders Club is opening a branch at
              the NYC campus. Same club, same workshops and hackathons, now in
              New York.
            </p>
            <div className="mt-9 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
              <Link className="btn btn--coral" to={NYC_JOIN_PATH}>
                Fill out the interest form
              </Link>
              <a
                className={TEXT_LINK}
                href="#nyc-events-heading"
                onClick={scrollToEvents}
              >
                See NYC events
              </a>
            </div>
          </div>
          <div className="nyc-art">
            <CityScene city="nyc" />
          </div>
        </div>
      </section>

      {/* What it is and who it's for, laid out like the homepage. */}
      <section aria-label="About the NYC branch" className="border-t border-rule">
        <div className="mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-24 lg:px-16">
          <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2>What we&apos;re bringing to New York</h2>
              <p className="mt-6 text-gray-text">
                Claude Builder Clubs are Anthropic&apos;s student-led campus
                communities. Ours started in Boston in 2025, running hands-on
                workshops, showcase nights where members demo what they have
                built, and the biggest hackathons at Northeastern.
              </p>
              <p className="mt-4 text-gray-text">
                The NYC branch is the same club, not a copy of it, and it will
                be shaped by the people who show up to the first meeting.
              </p>
            </div>
            <div>
              <h2>Who it&apos;s for</h2>
              <p className="mt-6 text-gray-text">
                Any Northeastern student at the NYC campus, from any program
                and any major. You do not need to know how to code. You describe
                what you want in plain English and build it from there.
              </p>
              <p className="mt-4 text-gray-text">
                It&apos;s free, and there is no application. Fill out the
                interest form and we&apos;ll invite you to the first meeting.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it starts: four short steps. */}
      <section
        aria-labelledby="nyc-steps-heading"
        className="border-t border-rule"
      >
        <div className="mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-24 lg:px-16">
        <h2 id="nyc-steps-heading">How it starts</h2>
        <ol className="nyc-steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="nyc-step">
              <h3 className="nyc-step__title">
                <span className="nyc-step__n" aria-hidden="true">
                  {i + 1}
                </span>
                {step.title}
              </h3>
              <p className="mt-2 text-gray-text">{step.body}</p>
            </li>
          ))}
        </ol>
        </div>
      </section>

      {/* NYC events, as the events page shows them. */}
      <section
        aria-labelledby="nyc-events-heading"
        className="border-t border-rule"
      >
        <div className="mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-24 lg:px-16">
          <h2 id="nyc-events-heading" className="nyc-anchor">
            Upcoming in New York
          </h2>
          <p className="mt-2 text-small text-gray-text">
            Everything is free and open to any student.
          </p>

          <ul className="event-tiles">
            {featured.map((event, i) => (
              <EventTile key={event.id} event={event} lead={i === leadIndex} />
            ))}
            {fillSpan > 0 && (
              <li
                className={`event-fill${featured.length === 0 ? " event-fill--full" : ""}`}
                style={{ "--fill-span": String(fillSpan) }}
              >
                <p className="event-fill__text">
                  {featured.length > 0
                    ? "No additional events"
                    : "No NYC events yet. The first one is the interest meeting."}
                </p>
                {featured.length === 0 && (
                  <p className="event-fill__action">
                    <Link className="sweep" to={NYC_JOIN_PATH}>
                      Fill out the interest form to get the invite
                    </Link>
                  </p>
                )}
              </li>
            )}
          </ul>

          <p className="mt-8">
            <Link to="/events" className={TEXT_LINK}>
              See the full club calendar
            </Link>
          </p>
        </div>
      </section>

      {/* Closing: a plain section, the same shape as the homepage text. */}
      <section
        aria-labelledby="nyc-join-heading"
        className="border-t border-rule bg-gray-light"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-16 sm:px-10 sm:py-20 lg:flex-row lg:items-end lg:justify-between lg:px-16">
          <div>
            <h2 id="nyc-join-heading">Get on the NYC list</h2>
            <p className="mt-4 max-w-measure-tight text-gray-text">
              Five questions, about thirty seconds. We&apos;ll email you the
              invite to the first interest meeting.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
            <Link className="btn btn--coral" to={NYC_JOIN_PATH}>
              Fill out the interest form
            </Link>
            <a
              className={TEXT_LINK}
              href={NYC_INSTAGRAM}
              target="_blank"
              rel="noopener noreferrer"
            >
              @claudeclub.neunyc on Instagram
            </a>
          </div>
        </div>
      </section>
    </>
  );
};

export default Nyc;
