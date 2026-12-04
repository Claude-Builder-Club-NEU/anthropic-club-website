import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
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
 * Below the masthead: a Mac / Windows switch, then one step card at a time
 * with Back and Next and a numbered rail to jump around. Every card is in the
 * prerendered HTML (the ones not on screen carry `hidden`), and "Show every
 * step" lays them all out in one column.
 *
 * Every command is a <Snippet>: it names WHERE it gets pasted (Mac Terminal,
 * the Ubuntu window on Windows, PowerShell, Claude Code, or a Claude chat),
 * has a Copy button, and says in one line what it does.
 *
 * WINDOWS IS WSL, NOT POWERSHELL. coop-crew runs on macOS, Linux, or Windows
 * inside WSL (its README, bootstrap.sh and install.ps1 all say so), so the only
 * PowerShell command here is the one that installs WSL. Claude Code has native
 * PowerShell and CMD installers, but a native install cannot run coop-crew, so
 * the Windows steps install it inside Ubuntu with the Linux line.
 * Sources: github.com/dudailia/coop-crew at v1.2 (README.md,
 * SETUP-WITH-CLAUDE.md, docs/talk/BEFORE-THE-TALK.md) and
 * code.claude.com/docs/en/setup.
 */

const OsContext = createContext("mac");
const useOs = () => useContext(OsContext);

const LABEL = {
  mac: "Mac · Terminal",
  ubuntu: "Windows · Ubuntu window",
  powershell: "Windows · PowerShell (as administrator)",
  // "either" is a terminal command that is the same on both: labelled for the
  // platform picked, so every line says exactly where it goes.
  either: { mac: "Mac · Terminal", windows: "Windows · Ubuntu window" },
  claude: "Claude Code",
  chat: "A new Claude chat",
};

/** One copyable command or prompt, with where it goes and what it does. */
const Snippet = ({ where, children, prose = false, what }) => {
  const os = useOs();
  const [copied, setCopied] = useState(false);
  const codeRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(children);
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
        <span className="snippet__where">
          {typeof LABEL[where] === "string" ? LABEL[where] : LABEL[where][os]}
        </span>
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
      {what && (
        <p className="snippet__what">
          <span className="snippet__whatlabel">What it does:</span> {what}
        </p>
      )}
    </div>
  );
};

/** Content for one platform only. Both render on the server; CSS shows one. */
const Only = ({ os, children }) => {
  const current = useOs();
  return (
    <div className="setuponly" hidden={current !== os}>
      {children}
    </div>
  );
};

/** A word or phrase that differs by platform, inline in a sentence. */
const OsText = ({ mac, windows }) => (useOs() === "windows" ? windows : mac);

/** A small aside: a fix, a heads-up, or what to expect. */
const Tip = ({ label = "Heads up", children }) => (
  <div className="setuptip">
    <span className="setuptip__label">{label}</span> {children}
  </div>
);

const SETUP_URL =
  "https://raw.githubusercontent.com/dudailia/coop-crew/v1.2/SETUP-WITH-CLAUDE.md";

const INSTALL_WHAT =
  "Downloads Anthropic's official Claude Code installer and runs it. It puts the claude program in a folder in your home directory (~/.local/bin). It shows no progress bar while it downloads, so give it a minute.";

const STEPS = [
  {
    id: "terminal",
    rail: "0",
    kicker: "Before you start",
    title: "Get a terminal ready",
    body: (
      <>
        <p>
          A terminal is a window where you type commands instead of clicking.
          Everything today starts in one. You also need a{" "}
          <strong>paid Claude plan (Pro or Max)</strong>: the free plan does not
          include Claude Code.
        </p>
        <Only os="mac">
          <p>
            Press <kbd>Command</kbd> + <kbd>Space</kbd>, type{" "}
            <strong>Terminal</strong>, then press <kbd>Return</kbd>. A window
            opens with a line ending in <code>%</code>. That is where you paste
            commands.
          </p>
          <Tip label="That's it on a Mac.">
            Press <strong>Next</strong> to install Claude Code.
          </Tip>
        </Only>
        <Only os="windows">
          <p>
            coop-crew runs on Linux, so on Windows it runs inside{" "}
            <strong>WSL</strong> (Windows Subsystem for Linux): Microsoft&apos;s
            built-in way to run Ubuntu Linux in a window. Setting it up once
            takes about five minutes and one restart.
          </p>
          <ol>
            <li>
              Click Start, type <strong>PowerShell</strong>, right-click{" "}
              <strong>Windows PowerShell</strong> and choose{" "}
              <strong>Run as administrator</strong>. Click Yes.
            </li>
            <li>Paste this and press Enter:</li>
          </ol>
          <Snippet
            where="powershell"
            what="Turns on WSL and installs Ubuntu, the Linux system coop-crew runs in. It downloads for a few minutes and then asks you to restart."
          >
            wsl --install
          </Snippet>
          <ol start={3}>
            <li>Restart your computer when it finishes.</li>
            <li>
              Click Start and open the new <strong>Ubuntu</strong> app. The
              first time, it asks you to make a Linux username and password. The
              password letters do not show while you type; that is normal.
              Remember it: Ubuntu asks for it when it installs things.
            </li>
          </ol>
          <p>
            From now on, every Windows command on this page goes into that{" "}
            <strong>Ubuntu window</strong>, not PowerShell or Command Prompt.
          </p>
          <Tip label="Why not just PowerShell or Command Prompt?">
            Claude Code itself can be installed there, but coop-crew&apos;s
            installer and tools only run on Mac or Linux, so it would stop at
            the next step. Installing everything inside Ubuntu avoids that.
          </Tip>
          <Tip label="No Ubuntu app after restarting?">
            In an administrator PowerShell, run{" "}
            <code>wsl --install -d Ubuntu-24.04</code>. The same line fixes an
            old Ubuntu 20.04, whose Python is too old for coop-crew.
          </Tip>
        </Only>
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
        <Only os="mac">
          <p>Paste this into Terminal and press Enter:</p>
          <Snippet where="mac" what={INSTALL_WHAT}>
            curl -fsSL https://claude.ai/install.sh | bash
          </Snippet>
        </Only>
        <Only os="windows">
          <p>
            Paste this into the <strong>Ubuntu window</strong> and press Enter.
            It is the same line as on a Mac, because Ubuntu is Linux:
          </p>
          <Snippet where="ubuntu" what={INSTALL_WHAT}>
            curl -fsSL https://claude.ai/install.sh | bash
          </Snippet>
        </Only>
        <p>When it finishes, check that it worked:</p>
        <Snippet
          where="either"
          what="Asks Claude Code for its version. A number such as 2.1.x means it is installed."
        >
          claude --version
        </Snippet>
        <Only os="mac">
          <Tip label="“command not found”?">
            Your Mac does not know where Claude Code was installed yet. Paste
            this, then try <code>claude --version</code> again:
          </Tip>
          <Snippet
            where="mac"
            what="Adds ~/.local/bin to the list of folders your Mac's terminal searches for programs (in ~/.zshrc), then reloads it."
          >
            {`echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc`}
          </Snippet>
        </Only>
        <Only os="windows">
          <Tip label="“command not found”?">
            Ubuntu does not know where Claude Code was installed yet. Paste
            this, then try <code>claude --version</code> again:
          </Tip>
          <Snippet
            where="ubuntu"
            what="Adds ~/.local/bin to the list of folders Ubuntu's terminal searches for programs (in ~/.bashrc), then reloads it."
          >
            {`echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc && source ~/.bashrc`}
          </Snippet>
        </Only>
        <p>Now start Claude Code and sign in:</p>
        <Snippet
          where="either"
          what="Starts Claude Code. The first time, it opens your browser to sign in. Use the Claude account that has Pro or Max."
        >
          claude
        </Snippet>
        <Only os="windows">
          <Tip label="No browser opened?">
            Claude Code prints a sign-in link in the Ubuntu window. Open it in
            your browser and sign in. If the page shows a code, paste it back
            into the Ubuntu window.
          </Tip>
        </Only>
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
          You are inside Claude Code now (you see a box to type in). Paste this
          and press Enter:
        </p>
        <Snippet
          where="claude"
          prose
          what="Points Claude at coop-crew's own setup guide. Claude checks your computer for git, Python 3.9 or newer and Node.js 18 or newer, downloads coop-crew into a coop-crew folder in your home directory (about 280 MB, mostly a browser engine that makes resume PDFs), installs it and runs a health check."
        >
          {`Set up coop-crew for me by following ${SETUP_URL}`}
        </Snippet>
        <Tip label="It asks before each command.">
          Read the one-line explanation above each command and choose{" "}
          <strong>Yes</strong> if it matches. Check back during the talk and say
          yes. It takes 2 to 10 minutes, mostly downloads.
        </Tip>
        <Only os="mac">
          <Tip label="A window pops up about developer tools?">
            If git or Python is missing, Claude asks you to run{" "}
            <code>xcode-select --install</code>, which opens an installer
            window. Click through it, then tell Claude it is done.
          </Tip>
        </Only>
        <Only os="windows">
          <Tip label="Asked for a password?">
            Commands that start with <code>sudo</code> install things into
            Ubuntu and need your Ubuntu password. Claude asks you to type them
            yourself with a <code>!</code> in front, for example{" "}
            <code>! sudo apt install -y git</code>, so the password prompt
            reaches you. The letters do not show while you type.
          </Tip>
        </Only>
        <p>
          You are done when it says <strong>coop-crew is installed</strong> and{" "}
          <strong>Health check: 0 problems</strong>. Lines marked{" "}
          <code>WARN</code> (like &ldquo;no profile yet&rdquo;) are notes, not
          problems.
        </p>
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
        <p>
          The crew&apos;s commands and safety guard only load when Claude Code
          starts inside the coop-crew folder, so restart it there. First, leave
          Claude Code:
        </p>
        <Snippet
          where="claude"
          what="Ends this Claude Code session and drops you back at the terminal prompt."
        >
          /exit
        </Snippet>
        <p>
          Then paste these into your{" "}
          <OsText mac="Terminal" windows="Ubuntu window" />,{" "}
          <strong>one at a time</strong>:
        </p>
        <Snippet
          where="either"
          what="Moves the terminal into the coop-crew folder. The ~ means your home folder."
        >
          cd ~/coop-crew
        </Snippet>
        <Snippet
          where="either"
          what="Starts Claude Code again, this time inside coop-crew."
        >
          claude
        </Snippet>
        <Tip label="It asks if you trust the folder.">
          The highlighted answer is <strong>No, exit</strong>. Press the down
          arrow once to pick <strong>Yes, I trust this folder</strong>, then
          press Enter. Trusting it turns on the crew&apos;s commands, its
          allowed tools and its safety guard.
        </Tip>
        <p className="setupswitch">
          From here on, paste everything into <strong>Claude Code</strong>, not
          the terminal. The commands are the same on Mac and Windows.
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
        <Snippet
          where="claude"
          what="coop-crew's health check: tools, logins, schedules, disk space, the kill switch and the last run. It changes nothing; it lists anything marked FAIL first, with the exact fix, then notes."
        >
          /crew-doctor
        </Snippet>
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
        <Snippet
          where="claude"
          what="A guided tour of the crew: its agents, the morning page you read, how approving works, the safety guard, and /stop, the kill switch."
        >
          /tour
        </Snippet>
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
        <Snippet
          where="claude"
          what="Runs the crew on a made-up student in a few seconds, using saved job boards instead of live agents, and opens TODAY.html: the one page you would read each morning. It submits and sends nothing."
        >
          /demo --offline
        </Snippet>
        <Tip label="Want the full version later?">
          <code>/demo</code> without <code>--offline</code> runs the real agents
          on the same made-up student, in about five minutes.
        </Tip>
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
          The crew is just files in the coop-crew folder (its agents live in{" "}
          <code>.claude/agents/</code>), so you can ask Claude Code to add or
          change anything. For example, paste this:
        </p>
        <Snippet
          where="claude"
          prose
          what="Asks Claude Code to write a new agent file for the crew. Read what it plans and say yes to the edits."
        >
          Create a new agent called interview-prep that writes the 5 most likely
          interview questions and answers for each role in my review pack, using
          only my facts.
        </Snippet>
        <p>Then run the demo again to see it work:</p>
        <Snippet
          where="claude"
          what="Re-runs the offline demo so you can see your new agent's output."
        >
          /demo --offline
        </Snippet>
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
          Open a <strong>new Claude chat</strong> (claude.ai or the Claude app,
          not your terminal) and paste this:
        </p>
        <Snippet
          where="chat"
          prose
          what="Turns that chat into a second pair of eyes: it helps you plan what to build, writes prompts for Claude Code, and reviews what Claude Code did when you paste its output back."
        >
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
        <p>Have your CV as a PDF and its file path ready.</p>
        <Only os="mac">
          <p>
            When <code>/setup</code> asks for your CV, drag the PDF from Finder
            into the Claude Code window. That pastes its path.
          </p>
        </Only>
        <Only os="windows">
          <p>
            Ubuntu cannot easily see your Windows Downloads folder, so copy the
            PDF into your Linux home folder first. Leave Claude Code with{" "}
            <code>/exit</code>, then paste this into the Ubuntu window, with
            your Windows user name and your file&apos;s name in place of the
            capital letters:
          </p>
          <Snippet
            where="ubuntu"
            what="Copies your CV from the Windows Downloads folder (/mnt/c is your C: drive) into your Linux home folder (~), where coop-crew can read it."
          >
            cp /mnt/c/Users/YOUR-WINDOWS-NAME/Downloads/YOUR-CV.pdf ~/
          </Snippet>
          <p>
            Then start Claude Code again with <code>cd ~/coop-crew</code> and{" "}
            <code>claude</code>. When <code>/setup</code> asks for your CV, give
            it <code>~/YOUR-CV.pdf</code>.
          </p>
        </Only>
        <p>Then paste:</p>
        <Snippet
          where="claude"
          what="Builds your profile from your CV, shows you what it filled in, and asks only what a CV cannot say: co-op dates, work authorization, targets and your own rules. It ends with a practice run that submits and sends nothing."
        >
          /setup
        </Snippet>
        <Tip label="About ten minutes.">
          It asks only about gaps and your rules. No CV handy?{" "}
          <code>/setup --full</code> runs the whole interview instead (about 30
          minutes). Your profile stays on your laptop, in the{" "}
          <code>profile/</code> folder.
        </Tip>
      </>
    ),
  },
  {
    id: "stuck",
    rail: "?",
    kicker: "Need help?",
    title: "Stuck?",
    body: (
      <>
        <p>
          Raise your hand and one of us will come over. Common fixes from the
          coop-crew docs:
        </p>
        <ul>
          <li>
            <strong>
              <code>claude: command not found</code>
            </strong>{" "}
            Run the PATH line from step 1 for your laptop, then open a new
            terminal.
          </li>
          <li>
            <strong>
              <code>/demo</code> stops at permission prompts
            </strong>{" "}
            Restart with <code>cd ~/coop-crew</code> and <code>claude</code>,
            and pick <strong>Yes, I trust this folder</strong>.
          </li>
          <li>
            <strong>
              <code>STOP: the kill switch is on</code>
            </strong>{" "}
            Type <code>/crew-resume</code> in Claude Code.
          </li>
          <li>
            <strong>Windows: everything is very slow</strong> coop-crew ended up
            on the Windows drive (<code>/mnt/c</code>). It belongs in your Linux
            home folder, <code>~/coop-crew</code>.
          </li>
          <li>
            <strong>Anything else</strong> Run <code>/crew-doctor</code> and
            show us the output.
          </li>
        </ul>
        <p>
          <strong>What next?</strong> <code>/run</code> runs a full daily cycle,{" "}
          <code>/today</code> opens your morning page, and <code>/approve</code>{" "}
          with an item&apos;s number is the only way anything gets submitted or
          sent.
        </p>
        <p>
          The repo, with the full README, is at{" "}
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
  const [os, setOs] = useState("mac");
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

  // Platform: a saved choice wins, else a guess from the browser. Read after
  // mount so the prerendered HTML (Mac) and the first render agree.
  useEffect(() => {
    let saved = null;
    try {
      saved = window.localStorage.getItem("setup-os");
    } catch {
      // Storage blocked: fall through to the guess.
    }
    if (saved === "mac" || saved === "windows") setOs(saved);
    else if (/Windows/i.test(navigator.userAgent)) setOs("windows");
  }, []);

  const pickOs = (next) => {
    setOs(next);
    try {
      window.localStorage.setItem("setup-os", next);
    } catch {
      // Not saved; the choice still holds for this visit.
    }
  };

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
      cardRefs.current[next]
        ?.querySelector("h2")
        ?.focus({ preventScroll: true }),
    );
  }, []);

  // Left and right arrows page through the steps, unless focus is in a field.
  useEffect(() => {
    if (showAll) return undefined;
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]"))
        return;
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
            your laptop. Pick Mac or Windows, then go step by step: copy each
            grey line, paste it where its label says, and do each step when Ilia
            gets to it.
          </p>

          <p className="meta posthead__meta">
            Building Agents for Co-op · Friday, December 4, 2026
          </p>
        </header>

        <OsContext.Provider value={os}>
          <div
            className="setup"
            ref={stepsRef}
            data-all={showAll ? "true" : undefined}
          >
            <div
              className="setupos-switch"
              role="group"
              aria-label="Your laptop"
            >
              <span className="setupos-switch__label">I&apos;m on a</span>
              {[
                ["mac", "Mac"],
                ["windows", "Windows PC"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="setupos-switch__btn"
                  aria-pressed={os === value}
                  onClick={() => pickOs(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="setup__top">
              <nav className="setuprail" aria-label="Setup steps">
                <ol>
                  {STEPS.map((step, i) => (
                    <li key={step.id}>
                      <a
                        href={`#${step.id}`}
                        className="setuprail__dot"
                        data-state={
                          i === current
                            ? "current"
                            : i < current
                              ? "done"
                              : undefined
                        }
                        data-bonus={step.rail === "+" ? "true" : undefined}
                        aria-current={
                          i === current && !showAll ? "step" : undefined
                        }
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
                <div
                  className="setupbar__fill"
                  style={{ width: `${progress}%` }}
                />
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
                  <h2
                    className="setupcard__title"
                    id={`${step.id}-title`}
                    tabIndex={-1}
                  >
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
        </OsContext.Provider>
      </div>
    </article>
  );
};

export default Setup;
