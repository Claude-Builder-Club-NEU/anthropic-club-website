import { Link } from "react-router-dom";
import { INTEREST_FORM } from "../lib/links";
import CityScene from "./CityScene";

/**
 * "Build with us in Boston" card, to the left of the NYC
 * card and built the same way: a full-bleed dusk scene (CityScene.jsx), a
 * title, paragraph, one button. The text link goes to /events.
 */
const InterestBanner = () => (
  <section className="scene-card" aria-labelledby="ib-heading">
    <CityScene city="boston" className="scene-card__art" />
    <div className="scene-card__body">
      <h2 id="ib-heading">Build with us in Boston</h2>
      <p>
        We&apos;re putting the calendar together now. Tell us you&apos;re
        interested and you&apos;ll hear about workshops, showcase nights and
        hackathons before they fill up.
      </p>
      <div className="scene-card__actions">
        <Link className="btn btn--coral" to={INTEREST_FORM}>
          Join the club
        </Link>
        <Link to="/events" className="text-link">
          See the calendar
        </Link>
      </div>
    </div>
  </section>
);

export default InterestBanner;
