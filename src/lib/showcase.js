/**
 * Claude Showcase: what /showcase asks, what counts as a valid answer, and how
 * a submission reaches the board.
 *
 * Built on the same shape as lib/feature.js (/featureme), and that file's
 * header is the long version of every decision here. The short version:
 *
 * THE DATABASE IS THE RECORD. A submission is written to the club's Supabase
 * project through submit_showcase() in supabase/showcase.sql. The Web3Forms
 * email is a nudge and is allowed to fail; the row is not.
 *
 * SEVEN QUESTIONS, chosen by the board and kept short on purpose, because the
 * list may be passed on to Anthropic and has to read cleanly as a table:
 *
 *   name, email   who, and where to write back
 *   project       what it is called
 *   summary       one line: what it does and how it uses Claude
 *   stage         how far along it is (pick one)
 *   link          REQUIRED (optional on /featureme): a GitHub repo, a YouTube
 *                 video, or a picture or PDF explaining it, shared as a link
 *                 (Google Drive etc). Any http/https URL is accepted.
 *   present       whether they will present it at the showcase
 *
 * OPTION KEYS ARE STORED, LABELS ARE RENDERED. Improve a label freely; changing
 * a `value` orphans every row already carrying the old one.
 */

import { rpc, hasBackend } from "./supabase";
import {
  NEU_EMAIL,
  EMAIL_MAX,
  normalizeEmail,
  validateName,
  validateEmail,
  validateOne,
  validateLink,
  normalizeLink,
  LINK_MAX,
} from "./feature";

export {
  hasBackend,
  NEU_EMAIL,
  EMAIL_MAX,
  LINK_MAX,
  normalizeEmail,
  validateName,
  validateEmail,
  validateOne,
};

/** One spelling of the route, shared by App.jsx, seo.js and any link to it. */
export const SHOWCASE_PATH = "/showcase";

/**
 * The event this form is collecting for. Shown on the welcome screen and in
 * the presenting question. When the next showcase is scheduled, change these
 * two strings and SHOWCASE_EVENT; the event key is stored on every row so
 * submissions from different showcases never mix.
 */
export const SHOWCASE_EVENT = "2026-12";
export const SHOWCASE_DATE = "Tuesday, December 8";
export const SHOWCASE_TIME = "6 to 7 pm";

/* -------------------------------------------------------------------------- *
 * The option lists.
 * -------------------------------------------------------------------------- */

/** How far along it is. Pick one. */
export const STAGES = [
  { value: "idea", label: "Idea or early prototype" },
  { value: "building", label: "In progress" },
  { value: "demo", label: "Working demo" },
  { value: "launched", label: "Launched, people are using it" },
];

/** Will they present it. Pick one. */
export const PRESENT = [
  { value: "yes", label: "Yes, I'll present" },
  { value: "maybe", label: "Not sure yet" },
  { value: "no", label: "No, just submitting it" },
];

/* -------------------------------------------------------------------------- *
 * Validation. Also enforced in supabase/showcase.sql; if the two disagree, the
 * database is right.
 * -------------------------------------------------------------------------- */

export const PROJECT_MAX = 120;
export const SUMMARY_MAX = 300;

export function validateProject(v) {
  const clean = (v || "").trim();
  if (!clean) return "Give it a name, even a working one.";
  if (clean.length > PROJECT_MAX) {
    return `Please keep the name to ${PROJECT_MAX} characters or fewer.`;
  }
  // Same CSV formula guard as the name field: this column ends up in a
  // spreadsheet export.
  if (/^\s*[=+@-]/.test(v || "")) return "Please start the name with a letter or number.";
  return "";
}

export function validateSummary(v) {
  const clean = (v || "").trim();
  if (!clean) return "Tell us in one line what it does and how it uses Claude.";
  if (clean.length > SUMMARY_MAX) {
    return `Please trim this to ${SUMMARY_MAX} characters or fewer.`;
  }
  return "";
}

/** Required here, unlike /featureme. Same http/https-only rules otherwise. */
export function validateShowcaseLink(v) {
  if (!(v || "").trim()) {
    return "Paste a link to a GitHub repo, a YouTube video, or a picture or PDF.";
  }
  return validateLink(v);
}

const REASONS = {
  name_required: "Please tell us your name.",
  name_invalid: "Please start your name with a letter.",
  email_invalid: "Check that address and try again.",
  email_domain: "Please use a Northeastern address.",
  project_required: "Give it a name, even a working one.",
  project_invalid: "Please start the name with a letter or number.",
  summary_required: "Tell us in one line what it does and how it uses Claude.",
  summary_too_long: `Please trim this to ${SUMMARY_MAX} characters or fewer.`,
  stage_required: "Pick how far along it is.",
  link_required: "Paste a link to a GitHub repo, a YouTube video, or a picture or PDF.",
  link_invalid: "Please use a link that starts with http:// or https://.",
  link_too_long: "Please use a shorter link.",
  present_required: "Let us know if you'll present.",
};

export function reasonMessage(reason) {
  return REASONS[reason] || "That did not go through. Try again in a moment.";
}

/* -------------------------------------------------------------------------- *
 * Submission.
 * -------------------------------------------------------------------------- */

const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || "";
const ENDPOINT = "https://api.web3forms.com/submit";

/**
 * Record a submission. Resolves when the row is durable, throws when it is not
 * (with `reason` when the database refused the answers).
 *
 * @param {{name:string,email:string,project:string,summary:string,stage:string,link:string,present:string}} answers
 * @param {{botcheck?: boolean, signal?: AbortSignal}} [options]
 */
export async function submitShowcase(answers, options = {}) {
  const clean = normalizeEmail(answers.email);

  const data = await rpc(
    "submit_showcase",
    {
      p_event: SHOWCASE_EVENT,
      p_name: (answers.name || "").trim(),
      p_email: clean,
      p_project: (answers.project || "").trim(),
      p_summary: (answers.summary || "").trim(),
      p_stage: answers.stage,
      p_link: normalizeLink(answers.link),
      p_present: answers.present,
    },
    { signal: options.signal }
  );

  if (!data?.ok) {
    const err = new Error(data?.reason || "rejected");
    err.reason = data?.reason;
    throw err;
  }

  notify(answers, clean, options.botcheck).catch(() => {});

  return true;
}

function labelFor(list, value) {
  return list.find((o) => o.value === value)?.label || "";
}

/** The optional email nudge. Never throws into the caller. */
async function notify(answers, clean, botcheck) {
  if (!ACCESS_KEY) return;

  await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      access_key: ACCESS_KEY,
      subject: `Claude Showcase: ${(answers.project || "").trim()}`,
      from_name: "Claude Builders Club website",
      botcheck: botcheck ? "true" : "",
      name: (answers.name || "").trim(),
      email: clean,
      project: (answers.project || "").trim(),
      summary: (answers.summary || "").trim(),
      stage: labelFor(STAGES, answers.stage),
      link: normalizeLink(answers.link),
      presenting: labelFor(PRESENT, answers.present),
      message:
        "This submission is also recorded in Supabase, table " +
        "public.showcase_submissions, which is the authoritative copy.",
    }),
  });
}
