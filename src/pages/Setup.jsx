import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import claudeSpark from "../assets/brand/claude-spark.svg";
import { ArrowLeftIcon, ArrowRightIcon } from "../components/Icons";

/**
 * /setup: the coop-crew setup guide from the "Building Agents for Co-op"
 * workshop (Friday, December 4, 2026), as a click-through tutorial.
 *
 * It wears the blog post shell on purpose (.postarticle, the ink banner plate
 * with the Spark, the title, the standfirst and the hairline colophon) so it
 * reads as one of the club's write-ups rather than a new kind of page.
 *
 * Below the masthead, the steps are one card at a time with Back and Next, and
 * a numbered rail to jump around. Every card is in the prerendered HTML (the
 * ones not on screen carry `hidden`), so the page works and searches before
 * JavaScript runs, and "Show every step" lays them all out in one column for
 * anyone who would rather scroll.
 *
 * Every grey line from the handout is a <Snippet>: it names WHERE it gets
 * pasted (terminal, Claude Code, or a Claude chat), because that is the thing
 * people got wrong in the room, and it has a Copy button.
 */

const WHERE = {
  terminal: "Paste into your terminal",
  claude: "Paste into Claude Code",
  chat: "Paste into a new Claude chat",
};

/** One copyable line (or paragraph) from the handout. */
const Snippet = ({ where, children, prose = false }) => {
  const [copied, setCopied] = useState(false);
  const codeRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const text = children;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard API (plain http, old browser): select the text so a
      // Ctrl/Cmd+C finishes the job.
      const range = document.createRange();
      range.selectNodeContents(codeRef.current);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="snippet" data-where={where}>
      <div className="snippet__bar">
        <span className="snippet__where">{WHERE[where]}</span>
        <button
          type="button"
          className="snippet__copy"
          onClick={copy}
          aria-label={copied ? "Copied" : `Copy: ${children}`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="snippet__code" data-prose={prose ? "true" : undefined}>
        <code ref={codeRef}>{children}</code>
      </pre>
    </div>
  );
};

/** A small aside: a fix, a heads-up, or what to expect. */
const Tip = ({ label = "Heads up", children }) => (
  <p className="setuptip">
    <span className="setuptip__label">{label}</span> {children}
  </p>
);

const SETUP_URL =
  "https://raw.githubusercontent.com/dudailia/coop-crew/v1.2/SETUP-WITH-CLAUDE.md";

const STEPS = [
  {
    id: "terminal",
    rail: "0",
    kicker: "Before you start",
    title: "Open a terminal",
    body: (
      <>
        <p>
          Everything starts in a terminal, the text window where you type
          commands. Open it the way your laptop wants:
        </p>
        <div className="setupos">
          <div className="setupos__card">
            <p className="setupos__name">Mac</p>
            <p>
              Press <kbd>Command</kbd> + <kbd>Space</kbd>, type{" "}
              <strong>Terminal</strong>, then press <kbd>Return</kbd>.
            </p>
          </div>
          <div className="setupos__card">
            <p className="setupos__name">Windows</p>
            <p>
              Open the <strong>Ubuntu</strong> app from the Start menu.
            </p>
          </div>
        </div>
        <Tip label="No Ubuntu app?">
          Pair up with someone on a Mac for today.
        </Tip>
      </>
    ),
  },
  {
    id: "step-1",
    rail: "1",
    kicker: "Step 1 of 7",
    title: "Install Claude Code",
    body: (
      <>
        <p>Paste this into your terminal and press Enter:</p>
        <Snippet where="terminal">
          curl -fsSL https://claude.ai/install.sh | bash
        </Snippet>
        <p>
          When it finishes, start Claude Code, then sign in with the account
          that has <strong>Claude Pro</strong>:
        </p>
        <Snippet where="terminal">claude</Snippet>
        <Tip label="Command not found on a Mac?">
          Run the PATH line the installer printed, then open a new terminal
          and try <code>claude</code> again.
        </Tip>
      </>
    ),
  },
  {
    id: "step-2",
    rail: "2",
    kicker: "Step 2 of 7",
    title: "Ask Claude to install coop-crew",
    body: (
      <>
        <p>
          You are inside Claude Code now. Paste this in and let Claude do the
          installing:
        </p>
        <Snippet where="claude" prose>
          {`Set up coop-crew for me by following ${SETUP_URL}`}
        </Snippet>
        <Tip label="What to expect">
          It stops to ask before each command. Check back during the talk and
          say yes.
        </Tip>
      </>
    ),
  },
  {
    id: "step-3",
    rail: "3",
    kicker: "Step 3 of 7",
    title: "Open coop-crew in Claude Code",
    body: (
      <>
        <p>First, leave Claude Code:</p>
        <Snippet where="claude">/exit</Snippet>
        <p>
          Then paste these into your terminal, <strong>one at a time</strong>:
        </p>
        <Snippet where="terminal">cd ~/coop-crew</Snippet>
        <Snippet where="terminal">claude</Snippet>
        <Tip label="It asks if you trust the folder.">
          The default is <strong>No</strong>, so press the down arrow, pick{" "}
          <strong>Yes</strong>, then press Enter.
        </Tip>
        <p className="setupswitch">
          From here on, paste everything into <strong>Claude Code</strong>, not
          the terminal.
        </p>
      </>
    ),
  },
  {
    id: "step-4",
    rail: "4",
    kicker: "Step 4 of 7",
    title: "Check that everything installed",
    body: (
      <>
        <Snippet where="claude">/crew-doctor</Snippet>
        <Tip label="Everything should pass.">
          Something failed? Raise your hand and one of us will come over.
        </Tip>
      </>
    ),
  },
  {
    id: "step-5",
    rail: "5",
    kicker: "Step 5 of 7",
    title: "Take the three-minute tour",
    body: (
      <>
        <Snippet where="claude">/tour</Snippet>
      </>
    ),
  },
  {
    id: "step-6",
    rail: "6",
    kicker: "Step 6 of 7",
    title: "Run the demo on your own laptop",
    body: (
      <>
        <Snippet where="claude">/demo --offline</Snippet>
      </>
    ),
  },
  {
    id: "build",
    rail: "+",
    kicker: "Bonus",
    title: "Build your own",
    body: (
      <>
        <p>
          Ask Claude Code to add or change anything. For example, paste this:
        </p>
        <Snippet where="claude" prose>
          Create a new agent called interview-prep that writes the 5 most likely
          interview questions and answers for each role in my review pack, using
          only my facts.
        </Snippet>
        <p>Then run the demo again to see it work:</p>
        <Snippet where="claude">/demo --offline</Snippet>
      </>
    ),
  },
  {
    id: "supervisor",
    rail: "+",
    kicker: "Bonus",
    title: "Give your Claude Code a supervisor",
    body: (
      <>
        <p>
          Open a <strong>new Claude chat</strong> (claude.ai or the app, not
          your terminal) and paste this:
        </p>
        <Snippet where="chat" prose>
          You&apos;re the supervisor for my Claude Code session, where I&apos;m
          building on coop-crew (github.com/dudailia/coop-crew), an AI crew that
          helps with my co-op search. Your job: help me brainstorm what to
          build, turn my ideas into clear prompts I can paste into Claude Code,
          and review what Claude Code did when I paste its output here. Point
          out mistakes, risks and anything that breaks the crew&apos;s rules.
          Keep answers short and give me the exact next prompt to paste.
        </Snippet>
      </>
    ),
  },
  {
    id: "step-7",
    rail: "7",
    kicker: "Step 7 of 7",
    title: "Set it up from your own CV",
    body: (
      <>
        <p>
          Have your CV as a PDF and know where it is.
        </p>
        <div className="setupos">
          <div className="setupos__card">
            <p className="setupos__name">Mac</p>
            <p>
              Drag the PDF from Finder into the Claude Code window to paste its
              path.
            </p>
          </div>
          <div className="setupos__card">
            <p className="setupos__name">Windows</p>
            <p>Copy the PDF into your Linux home folder first.</p>
          </div>
        </div>
        <p>Then paste:</p>
        <Snippet where="claude">/setup</Snippet>
        <Tip label="About ten minutes.">
          It asks only about gaps and your rules.
        </Tip>
      </>
    ),
  },
  {
    id: "stuck",
    rail: "?",
    kicker: "Done, or stuck?",
    title: "You're set up",
    body: (
      <>
        <p>
          Stuck anywhere? Raise your hand and one of us will come over. The
          repo, with the full README, is at{" "}
          <a
            className="sweep"
            href="https://github.com/dudailia/coop-crew"
            target="_blank"
            rel="noopener noreferrer"
          >
            github.com/dudailia/coop-crew
          </a>
          .
        </p>
        <p>
          Got something working? Show it off at the{" "}
          <Link className="sweep" to="/showcase">
            Claude Showcase
          </Link>
          .
        </p>
      </>
    ),
  },
];

const indexForHash = (hash) => {
  const id = hash.replace(/^#/, "");
  const i = STEPS.findIndex((s) => s.id === id);
  return i < 0 ? 0 : i;
};

const Setup = () => {
  const [current, setCurrent] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const stepsRef = useRef(null);
  const cardRefs = useRef([]);

  // The hash is read after mount, never during render, so the prerendered HTML
  // and the first client render agree.
  useEffect(() => {
    const sync = () => setCurrent(indexForHash(window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const go = useCallback((i) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, i));
    setCurrent(next);
    window.history.replaceState(null, "", `#${STEPS[next].id}`);
    // Bring the top of the card back on screen when Next is pressed at the
    // bottom of a long step, but never move a page that is already there.
    const top = stepsRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) {
      stepsRef.current.scrollIntoView({ behavior: "instant", block: "start" });
    }
    // Move focus to the new card's heading so keyboard and screen-reader users
    // land on it, without scrolling a second time.
    requestAnimationFrame(() =>
      cardRefs.current[next]?.querySelector("h2")?.focus({ preventScroll: true })
    );
  }, []);

  // Left and right arrows page through the steps, unless focus is in a field.
  useEffect(() => {
    if (showAll) return undefined;
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") go(current + 1);
      if (e.key === "ArrowLeft") go(current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, go, showAll]);

  const progress = ((current + 1) / STEPS.length) * 100;

  return (
    <article className="mx-auto w-full max-w-6xl px-6 pb-16 pt-12 sm:px-10 sm:pb-24 sm:pt-16 lg:px-16">
      <div className="postarticle">
        <header className="posthead">
          <div className="postbanner">
            <img
              className="postbanner__mark"
              src={claudeSpark}
              alt=""
              width="94"
              height="94"
            />
          </div>

          <h1 className="posthead__title">Set up coop-crew</h1>

          <p className="lead posthead__lead">
            Your own AI crew for the co-op search, running in Claude Code on
            your laptop. Seven short steps: copy each grey line, paste it where
            the label says, and do each step when Ilia gets to it.
          </p>

          <p className="meta posthead__meta">
            Building Agents for Co-op · Friday, December 4, 2026 · About 20 min
          </p>
        </header>

        <div className="setup" ref={stepsRef} data-all={showAll ? "true" : undefined}>
          <div className="setup__top">
            <nav className="setuprail" aria-label="Setup steps">
              <ol>
                {STEPS.map((step, i) => (
                  <li key={step.id}>
                    <a
                      href={`#${step.id}`}
                      className="setuprail__dot"
                      data-state={
                        i === current ? "current" : i < current ? "done" : undefined
                      }
                      data-bonus={step.rail === "+" ? "true" : undefined}
                      aria-current={i === current && !showAll ? "step" : undefined}
                      title={`${step.kicker}: ${step.title}`}
                      onClick={(e) => {
                        if (showAll) return;
                        e.preventDefault();
                        go(i);
                      }}
                    >
                      <span aria-hidden="true">{step.rail}</span>
                      <span className="sr-only">{`${step.kicker}: ${step.title}`}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <button
              type="button"
              className="setup__toggle sweep"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "One step at a time" : "Show every step"}
            </button>
          </div>

          {!showAll && (
            <div className="setupbar" aria-hidden="true">
              <div className="setupbar__fill" style={{ width: `${progress}%` }} />
            </div>
          )}

          {STEPS.map((step, i) => {
            const prev = STEPS[i - 1];
            const next = STEPS[i + 1];
            return (
              <section
                key={step.id}
                id={showAll ? step.id : undefined}
                ref={(el) => (cardRefs.current[i] = el)}
                className="setupcard"
                hidden={!showAll && i !== current}
                aria-labelledby={`${step.id}-title`}
              >
                <p className="meta setupcard__kicker">{step.kicker}</p>
                <h2 className="setupcard__title" id={`${step.id}-title`} tabIndex={-1}>
                  {step.title}
                </h2>
                <div className="setupcard__body postprose">{step.body}</div>

                {!showAll && (
                  <div className="setupcard__nav">
                    {prev ? (
                      <button
                        type="button"
                        className="setupcard__back"
                        onClick={() => go(i - 1)}
                      >
                        <ArrowLeftIcon aria-hidden="true" />
                        Back
                      </button>
                    ) : (
                      <span />
                    )}
                    {next && (
                      <button
                        type="button"
                        className="btn btn--coral"
                        onClick={() => go(i + 1)}
                      >
                        {i === 0 ? "Start step 1" : `Next: ${next.title}`}
                        <ArrowRightIcon aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </article>
  );
};

export default Setup;
