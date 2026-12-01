import { Link } from "react-router-dom";
import claudeSpark from "../assets/brand/claude-spark.svg";
import ShowcaseForm from "../components/ShowcaseForm";

/**
 * Claude Showcase submissions. Mode: complete one task.
 *
 * Chromeless for the same reasons as /featureme (see the header of
 * pages/FeatureMe.jsx): the flow's nav chevrons and progress rail are fixed to
 * the viewport and would sit on the footer and the sticky CTA inside Layout.
 * Close goes to /events, since the showcase is an event and that is where
 * people find it.
 */
const Showcase = () => (
  <div className="pf">
    <div className="pf__bar">
      <Link
        to="/"
        className="pf__brand no-underline"
        aria-label="Claude Builders Club, home"
      >
        <img src={claudeSpark} alt="" width="24" height="24" />
        <span>Claude Builders Club</span>
      </Link>

      <Link to="/events" className="pf__exit no-underline">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <line x1="5" y1="5" x2="19" y2="19" />
          <line x1="19" y1="5" x2="5" y2="19" />
        </svg>
        Close
      </Link>
    </div>

    <main id="main" className="pf__main">
      <div className="pf__inner">
        <ShowcaseForm />
      </div>
    </main>
  </div>
);

export default Showcase;
