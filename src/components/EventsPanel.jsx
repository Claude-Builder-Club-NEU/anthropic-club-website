import { upcoming, useEventClock } from "../lib/events";
import EventRow from "./EventRow";
import InterestBanner from "./InterestBanner";
import NycBanner from "./NycBanner";

/**
 * Homepage events block: the interest banner, then whatever is coming up listed
 * directly beneath it, each row ending in an RSVP pushed to the right so it
 * lines up with the banner's own right edge.
 *
 * The banner used to be this block's *empty state* and also sat on the events
 * page. It now leads here unconditionally and appears nowhere else, so the
 * homepage carries the persuasion and the events page carries the operating
 * detail. With nothing on the calendar the banner is the whole block, which is
 * the honest empty state anyway: it already says the calendar is being put
 * together.
 *
 * The section is named "Get involved" for assistive tech: it holds both cards
 * and the event list, so neither card's heading should name the whole thing.
 */
const EventsPanel = ({ limit }) => {
  const now = useEventClock();
  const events = upcoming(now);
  const shown = limit ? events.slice(0, limit) : events;

  return (
    <section
      aria-label="Get involved"
      className="mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-24 lg:px-16"
    >
      {/* Boston ("Build with us") and NYC, side by side on wide screens. */}
      <div className="home-bands">
        <InterestBanner />
        <NycBanner />
      </div>

      {shown.length > 0 && (
        <ul className="home-events">
          {shown.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default EventsPanel;
