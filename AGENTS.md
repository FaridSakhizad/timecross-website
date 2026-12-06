# AGENTS.md

Instructions for AI coding agents working in this repository. Humans: start with `README.md`, which
has the commands, the checks, the deploy, the commit rules and the project structure. This file
does not repeat them; it adds what an agent needs to work here the way the project is run.

## The project

TimeCross: the website of a world clock app, with web tools — world clock, meeting planner (the
"grid"), time zone converter, 24-hour clock — and SEO pages around them (time difference between
cities, zone conversions, single hours). React 19 + Vite 8 + react-router 8, server-side rendered by
a Cloudflare Worker, deployed by Cloudflare Workers Builds on push to `master` (production) and
`stage`. Eight interface languages.

The owner designs the site directly in the code and often edits styles and markup at the same time
as an agent works. Before changing a file, look at `git status` and `git diff`, read the file as it
is now, change only what the task needs and leave the owner's uncommitted edits alone.

## Working rules

- **Do not commit, push or create branches** unless asked. At the end of a change, give a commit
  message that follows `README.md` → Commits: an allowed type, a scope from `commitlint.config.js`
  (or none), imperative and lowercase. The `commit-msg` hook and CI reject anything else.
- **Do not run git commands that write to the repository** (`checkout`, `restore`, `reset`, `stash`)
  to undo an edit: put the file's content back instead (`git show HEAD:path`).
- **Do not change the process** — CI, hooks, branches, commit conventions, dependencies — without
  discussing it first.
- **Never edit `.github/` or `.husky/`** without being asked.
- Run before handing a change over: `npx tsc -b --noEmit`, `npx eslint .`, `npm test`
  (`npm run check` does all of them plus the Worker types). Fix what you broke; report failures you
  did not cause instead of "fixing" someone else's work in progress.
- Say what you could not check (a real phone, a browser, the production build).
- After changing `server/`, restart `npm run dev` completely: the Cloudflare plugin does not always
  reload the Worker, and the old server code keeps answering. Client code reloads on its own.

## Code style

ESLint enforces most of it, including custom rules in `eslint-rules/`; `npx eslint --fix` sorts out
spacing and import order. Beyond the linter:

- Roomy code: a blank line between blocks, one item per line in multi-line lists, one JSX prop per
  line. No nested ternaries, no `++`/`--`. The code is read by team leads.
- Comments say why, in plain sentences, at the level of the thing they describe (see
  `src/components/TimelineGrid/` for the tone). Keep them true when the code changes.
- Modules imported by the Node tests import other modules with the `.ts` extension.
- A file that exports a React component exports only components (react-refresh): put shared
  helpers and constants in a separate `.ts` file.
- Time zone and date math goes through `src/utils/time.ts`; do not re-implement it.
- User settings are read with `usePreferences()`, not passed through props.

## The planner (`src/components/TimelineGrid/`)

Read its `README.md` before changing it. `desktop/` and `mobile/` never import each other; what they
share is in `shared/`. Class names with a `_desktop` or `_mobile` modifier are styled only in that
layout's own stylesheets (`tests/plannerArchitecture.test.mjs`). The selection controllers read the
grid's geometry and own the frame's DOM; React renders the cells and the card.

## Words

- The product's entity is an **event** (German: *Termin*), not a meeting. Use "event" in the
  interface, the event card, link previews and legal texts.
- "Meeting" stays only where it is a search term: SEO titles, descriptions and headings, the texts
  of the planner, home and converter pages, the name "Meeting Planner" and links to it, the path
  `/meeting-time-planner`. Translation keys and code identifiers that say "meeting" are not renamed.

## Translations (`src/i18n/locales/`)

- Eight languages: `en` (the reference), `ru`, `uk`, `de`, `es`, `fr`, `pt-BR`, `pt`. A new or
  changed string goes into every file in the same change; `tests/locales.test.mjs` checks the keys.
- Write the JSON with two-space indentation, real characters (not `\u` escapes) and a final newline,
  so a diff shows only the strings that changed.
- Translate for the reader, not word for word; keep European and Brazilian Portuguese apart (see
  `README.md` → Portuguese).

## SEO

- `src/routes.ts` says which pages are indexed and their canonical pages; `src/seoMetadata.ts` builds
  `<head>`. Variants of a page (a shared event, an unlisted city pair, the zen tools `/cities`,
  `/grid`, `/convert`) are `noindex` with a canonical.
- Server HTML is cached per day at the edge: it cannot depend on the visitor (time, time zone).
  Things that need the visitor's clock switch in the browser after hydration.
- After a deploy that adds pages, `npm run indexnow` and commit `scripts/indexnow/submitted.txt`.

## Analytics and privacy

Only named events, sent through the Worker (`/api/e`) to PostHog EU: no autocapture, no session
replay, no heatmaps, no cookies, no IP address, never the text a person typed. The event list is
typed in `src/analytics/events.ts`. A new kind of data collected means a change to the privacy policy
(`legal.privacy` in the locales) in the same change.

## Tests (`tests/`)

Node's test runner, no browser. Test what a person gets — labels, `aria-label`s, button texts,
`data-*` attributes, selected hours, links, `<head>` tags — not how it is laid out: no assertions on
class names, wrappers or the order of elements, so that design changes do not break tests.
