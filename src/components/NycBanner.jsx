import { Link } from "react-router-dom";
import { NYC_HUB_PATH, NYC_JOIN_PATH } from "../lib/links";
import CityScene from "./CityScene";

/**
 * NYC campus card on the homepage, to the right of the Boston "Build with
 * us" card and built the same way: a full-bleed dusk scene (CityScene.jsx),
 * a title, paragraph, one button.
 *
 * The button opens the NYC interest form, a separate form and list from the
 * one every other "Join the club" button opens. The text link goes to /nyc.
 */
const NycBanner = () => (
  <section className="scene-card" aria-labelledby="nyc-heading">
    <CityScene city="nyc" className="scene-card__art" />
    <div className="scene-card__body">
      <h2 id="nyc-heading">Now building in New York City</h2>
      <p>
        We&apos;re opening a branch at Northeastern&apos;s NYC campus. Tell us
        you&apos;re in and we&apos;ll invite you to the first interest meeting.
      </p>
      <div className="scene-card__actions">
        <Link className="btn btn--coral" to={NYC_JOIN_PATH}>
          Join the club
        </Link>
        <Link to={NYC_HUB_PATH} className="text-link">
          Explore NYC
        </Link>
      </div>
    </div>
  </section>
);

export default NycBanner;
