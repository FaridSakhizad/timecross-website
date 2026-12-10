# TimeCross Website

[![CI](https://github.com/FaridSakhizad/timecross-website/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/FaridSakhizad/timecross-website/actions/workflows/ci.yml)

Marketing site and web widgets for TimeCross (world clock, time zone converter, meeting planner).
React 19 + Vite, server-side rendered by a Cloudflare Worker (`server/index.ts` routes requests to
`server/pages.ts` for pages and `server/contact.ts` for the contact form).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the Worker running locally |
| `npm run build` | Type-check and build the client and the Worker |
| `npm test` | Run all tests in `tests/` (Node test runner, no extra dependencies) |
| `npm run lint` | ESLint |
| `npm run cf-typegen` | Regenerate `worker-configuration.d.ts` (Worker `Env`) after changing `wrangler.jsonc` |
| `npm run check` | Worker types up to date, type-check, lint and test — run before every commit |
| `npm run indexnow` | Tell Bing, Yandex and the other IndexNow engines about the new pages of the live sitemap |

Node version: see `.nvmrc`.

## Checks and deploy

- **CI** (`.github/workflows/ci.yml`, GitHub Actions): every push to `master` and `stage` and every pull
  request runs `npm ci`, `npm run check` and `npm run build` on a clean install.
- **Deploy**: Cloudflare Workers Builds deploys `master` (production) and `stage` on push. Its build
  command is `npm run check && npm run build`, so a commit with failing checks is not deployed.
- **Branch protection** (`.github/rulesets/protect-master.json`): a GitHub ruleset for `master` — changes
  only through pull requests with a green `check`, no force pushes or deletion. It is kept disabled
  while the site is in 0.x. To turn it on: Settings → Rules → Rulesets → New ruleset → Import a ruleset,
  choose the file, set Enforcement status to Active.
- **IndexNow**: after a deploy that adds pages, `npm run indexnow` sends the pages of the live sitemap
  that were not sent before (`--dry-run` lists them, `--all` sends every page, or pass URLs). The pages
  sent are kept in `scripts/indexnow/submitted.txt`: commit it. The key is served as
  `public/{key}.txt`. Google does not take part: Search Console and the sitemap serve it.

## Commits

Messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary` —
imperative, lowercase, no period. One commit is one change: if the summary needs an "and", it is two commits.

```
feat(converter): restore the link on back and forward
fix(server): keep the query string in language redirects
refactor(planner): share the nearest-row search between desktop and mobile
ci: run checks and build on GitHub Actions
```

- **Types**: `feat` (new for users), `fix`, `refactor` (no behaviour change), `perf`, `test`, `style`
  (CSS and formatting), `docs`, `build` (build and dependencies), `ci`, `chore`, `revert`.
- **Scopes** (optional, the list is in `commitlint.config.js`): `cities`, `planner`, `converter`, `home`,
  `legal`, `ui`, `i18n`, `seo`, `settings`, `server`, `contact`, `data`, `deps`, `lint`.
- **Body** (after a blank line): why, and what a reader should know. A breaking change gets `!`
  (`feat(seo)!: …`) or a `BREAKING CHANGE:` line.

Checked by commitlint: locally by the `commit-msg` hook (installed by `npm install` through husky) and in CI.
`git config commit.template .gitmessage` puts a reminder into the commit editor.

Releases are git tags with the version from `package.json`: `git tag v0.9.0 && git push --tags`.

## Structure

- `src/routes.ts` — the list of pages: path, SEO texts, indexing, canonical page, widgets. Routing, redirects, `<head>`
  tags, widget preloading and the sitemap test all read it. To add a page, add it there and map its component in
  `PAGE_COMPONENTS` in `src/App.tsx` (and to `public/sitemap.xml` if it is indexed).
- `src/pages/` — one component per page. A URL that is not a page renders `NotFoundPage` with status 404
  (no redirect); a missing file is a plain 404 (`not_found_handling: "none"` in `wrangler.jsonc`).
- `src/seoMetadata.ts` — everything page-specific in `<head>` (`getHeadTags`): the Worker renders it, `Seo` updates it
  on client-side navigation.
- `src/components/` — widgets and page sections, one folder each with an `index.ts` entry. The planner
  (`components/TimelineGrid/`) has its own README.
- `src/hooks/` — hooks shared by several components.
- `src/settings.ts` — user settings in localStorage with a subscribable store; read them in components with
  `usePreferences()` from `src/hooks/` (time format, color mode, planner pan), not through props.
- `src/components/Modal/` — every dialog: portal, scroll lock, Escape, focus trap and focus return.
- `src/utils/time.ts` — all timezone and date math (offsets, DST, day shifts). Do not re-implement these helpers in components.
- `src/i18n/` — translations (`locales/*.json`, English is the reference) and language routing.
- `server/` — Worker: SSR, SEO tags, language redirects and the `/api/contact` endpoint.
- `server/eventImage.ts` — a shared event's link preview picture (`/og/event.jpg`): Satori, resvg and MozJPEG on
  WebAssembly, with Inter in `server/fonts/` (cut down with `pyftsubset` to Latin, Greek and Cyrillic).

## Contact form protection

`/api/contact` checks, in this order: a per-IP rate limit (`CONTACT_RATE_LIMITER` in `wrangler.jsonc`,
3 requests per 60 s), a honeypot field and a minimum fill time, field validation, then Cloudflare Turnstile
(`server/contactProtection.ts`).

- Local development: `cp .dev.vars.example .dev.vars` (Cloudflare's test secret). The client uses the test site key automatically.
- Production: put the public site key into `.env.production` as `VITE_TURNSTILE_SITE_KEY` (see `.env.example`)
  and the secret into Cloudflare: `npx wrangler secret put TURNSTILE_SECRET_KEY`. Without the secret the form rejects every message (503).

## City data

`public/data/cities-search.json` (search in "Add city") and `public/data/city-names/{lang}.json` (localized names of
selected cities) are generated by `npm run data:cities` from the mobile app's SQLite database and, for German and
Portuguese names that the app database lacks, from GeoNames
[`alternateNamesV2`](https://download.geonames.org/export/dump/alternateNamesV2.zip). Put both in `data-source/`
(git-ignored) as `cities.db` and `alternateNamesV2.txt`, or pass `--db` and `--alternate-names`. GeoNames data is
CC BY 4.0; the attribution is on the privacy policy page. Commit the generated files; `tests/cityData.test.mjs` checks
they are consistent.

GeoNames German and Portuguese names are cleaned up automatically (district variants in German- and Portuguese-speaking
countries are not shown, Brazilian cities keep their base names). Display names are fixed by hand in
`scripts/city-data/name-overrides.json` (`"name": null` shows the base name): `pt` for wrong data in both Portuguese
variants, `pt-PT` and `pt-BR` for spellings of one variant, `de` for German.

## Portuguese

There are two Portuguese interfaces: European (`pt`, `/pt/`, `locales/pt.json`) and Brazilian (`pt-BR`, `/pt-br/`,
`locales/pt-BR.json`). Menus list both: "Português (BR)" and "Português (PT)". On a first visit, Brazilian is the
default; European opens when the browser has a non-Brazilian regional Portuguese locale (`pt-PT`, `pt-AO`...), or no
regional Portuguese locale and the time zone of Portugal or a Portuguese-speaking country outside Brazil
(`getPortugueseVariant` in `src/i18n/languageRouting.ts`). The server picks the version from `Accept-Language` the same
way, without the time zone.
Keep the two locale files in sync when texts change.
