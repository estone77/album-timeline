# Album Timeline: project write-up

A running record for presenting this project. Everything here was actually built or decided;
dates are in the milestone log. Status as of 2026-12-31: setup, data-source validation, date-validation rule, 545-album pool
selection, and curation run done (385 of 536 albums auto-accepted, 151 queued for review);
review, merge, and gameplay next.

## Summary

**Elevator pitch:** A mobile web game where you hear a song, see the album cover, and place the
album on a timeline in order of original release. Keep going until three wrong placements and
chase a high score; name the artist or song for bonus borders.

Album Timeline is a mobile-first single-page application (SPA) targeting iOS Safari, built with
Vite, React, and TypeScript as a static site. Artwork and 30-second previews come from the
iTunes Search API, while release dates come from a curated, version-controlled JSON dataset that
is cross-checked against MusicBrainz, because API dates are unreliable for reissues and regional
releases. The game rules are designed as pure logic, isolated from the UI, so phase 2 (multiplayer) can
move them behind a server without a rewrite.

## Tech stack and architecture

| Layer | Choice | Reasoning |
| --- | --- | --- |
| Build tool / dev server | Vite 8 | Fast dev server with hot module replacement; static `dist/` output; `--host` serves on the LAN for real-device testing |
| UI | React 19 | Component model; game state fits a reducer pattern that can later run on a server |
| Language | TypeScript 7 | Typed data schema and game state; strict checks are on by default in TS 7 (verified: implicit `any` and `null` errors), and `noUnusedLocals`/`noUnusedParameters` catch dead code at compile time |
| Testing | Vitest 5 | Shares Vite's config; tests pure logic and data quality without a browser |
| Linting | Oxlint | create-vite's default; also enforces an architectural boundary (below) |
| Runtime | Node 26 LTS | Pinned with `.nvmrc`, `engines`, and `devEngines` (npm refuses other versions) |
| Hosting | Free static hosting (GitHub Pages planned) | Phase 1 needs no backend: the album catalog ships as a JSON file and high scores stay on the device |
| Data | iTunes Search API + curated `albums.json` | See key decisions |

**Architecture (current and planned):**

- `src/data/`: curated dataset (`albums.json`), its TypeScript interface, and data-quality
  validation run by the test suite.
- `src/game/` (planned): game rules as a pure reducer, `(state, action) => state`. A lint rule
  (`no-restricted-imports` scoped to `src/game/**`) blocks React and UI imports, so the rules
  stay portable to a server.
- `spikes/`: reproducible experiments with committed results, kept out of the production build.

## Key technical decisions and trade-offs

- **iTunes Search API over Spotify and Deezer.** Spotify's developer policy prohibits games.
  Deezer's API sends no CORS allow-origin header and its preview URLs are signed with a
  ~15-minute expiry, which would force a proxy server. iTunes needs no auth, is CORS-enabled,
  and has stable preview URLs that can be stored in a static JSON file. Trade-off: Apple's terms
  restrict previews to promotional use, recorded as an open question before public hosting.
- **Static site, no backend (for now).** Zero hosting cost and no server to operate; the API's
  CORS support lets the browser call it directly. A backend is deferred to phase 2, and only if
  multiplayer goes online across devices.
- **Curated dataset as source of truth.** API release dates are wrong for reissues, and
  regional releases differ. Each album stores `released` (original month) plus both source
  dates (`dateSources`) for provenance, and a `note` when sources conflict.
- **Month precision (`YYYY-MM`).** Sources disagreed on the exact day for half the sample, while
  months agreed 9/10. ISO 8601 year-month strings sort correctly as plain text and avoid
  time-zone bugs from parsing `Date` objects.
- **Strict date-validation rule.** `released` must equal the earliest month across the
  sources, and a `note` is required whenever sources disagree. This enforces the "earliest
  worldwide release" convention in code rather than only in documentation. Trade-off: if a
  curator knows an earlier date than both sources, they must add a third source to pass.
  Specified test-first: 5 failing tests written 2026-12-09, implementation passed them 2026-12-29.
- **Game state as a pure reducer (planned).** A pure function is deterministic and testable,
  and the same code can run in the browser (phase 1) or on an authoritative server (phase 2).
- **Static curated catalog over live API fetches.** No API returns "well-known albums"; live
  fetches would bring unchecked reissue dates, guess the wrong song, and hit iTunes's ~20
  calls/min limit at every game start. Instead a 545-album catalog ships with the game and each
  game shuffles it client-side. Hosting cost is the same at 10 or 500 albums (~50 KB of JSON);
  the real cost is curation time, which a script plus automated validation reduces to
  reviewing only flagged conflicts.
- **Simplest date rule kept after reconsidering.** Switching to US release dates was decided,
  then reverted the same day: US dates need per-edition country filtering in MusicBrainz
  (with special cases for worldwide digital releases), while "earliest worldwide" is one field.
- **Data separated from page code.** The final pool was exported from the picker page into a
  data-only seed file (`curation/seed-albums.json`, one record per line) so edits produce
  one-line diffs and can't break code.
- **Repository hygiene for two operating systems.** `.gitattributes` normalizes line endings to
  LF; `.editorconfig` and shared VS Code settings keep formatting identical; commit identity
  uses a GitHub noreply email set per repo.

## Challenges (STAR)

**Keyword search missed original albums**
- *Situation:* iTunes keyword search for "Nirvana Nevermind" and "Pink Floyd The Dark Side of
  the Moon" returned tribute and cover albums; the originals weren't in the top 15.
- *Task:* reliably find the original edition of each curated album.
- *Action:* replaced keyword search with a two-step lookup: resolve the artist's ID, list that
  artist's full catalog, then match the exact album title (falling back to the earliest edition).
- *Result:* 10 / 10 albums matched to the correct original edition.

**API release dates were unreliable**
- *Situation:* 8 of 36 title-matching iTunes releases carried a reissue year (e.g.
  *1989 (Taylor's Version)*, 2023), song records carried the single's date instead of the
  album's (4 / 10), and iTunes used the US date for Sgt. Pepper rather than the earlier UK date.
- *Task:* store a trustworthy original release month for every album.
- *Action:* read dates only from album records, cross-checked each against MusicBrainz's
  earliest-release date, stored both full dates for provenance, and stored `released` at month
  precision with a note on conflicts.
- *Result:* 9 / 10 months agreed across sources; the one conflict is documented and resolved by
  an explicit rule (earliest worldwide release).

**Choosing an audio source a static site can use**
- *Situation:* the game needs 20 s+ clips with no login or subscription, and no backend in
  phase 1.
- *Task:* verify a source before building on it, including iOS Safari playback.
- *Action:* wrote a probe that checks auth, CORS headers, HTTP range support, and the audio
  format by parsing the MP4 header from a 64 KB range request (no full download, per Apple's
  terms), and compared Deezer on the same checks; built a tap-to-play test page for the iPhone.
- *Result:* iTunes passed every automated check (30.02 s AAC, 206 range support, CORS `*`,
  stable URLs); Deezer failed on CORS and 15-minute URL expiry. On a real iPhone, all 5
  playback tests passed (including silent mode and delayed play on an unlocked element),
  confirming the tap-to-unlock, single-audio-element pattern.

**An edit script silently broke the pool picker**
- *Situation:* the album-selection page rendered nothing after two updates. Data checks had
  passed because the album list was intact.
- *Task:* find and fix the cause, and stop it recurring.
- *Action:* traced it to an edit script that split the file on a delimiter (a backtick followed by a semicolon) that
  also appeared in the page's code, discarding everything after the second match. Rebuilt the
  code from the last good commit, split only at the first match after the data, and added a
  syntax check plus a smoke test (running the page script against a stub DOM) after every edit.
- *Result:* page restored; later edits verified before release. Longer-term fix: the final
  data moved into its own file, away from page code.

**Automating curation without trusting either source**
- *Situation:* 536 albums needed IDs, previews, artwork, and an original release month, and
  the owner didn't want to review each one. Both APIs had known errors (reissue dates,
  promos, year-only data).
- *Task:* auto-accept only entries that are provably right, and queue the rest with reasons.
- *Action:* built a cached, resumable ETL script; auto-accept requires the shared validator to
  pass, exact artist/album/song matches, and a year sanity check. A 30-album pilot exposed
  six bugs before the full run (a query-escaping bug, promo dates, a Unicode normalization bug,
  cached empty answers, among others); each fix got a unit test.
- *Result:* 385 of 536 (72%) accepted automatically, 0 duplicates; 151 flagged with reasons
  and candidates. Every remaining flag needs human judgment, not a code fix.

## Skills and concepts demonstrated

- REST API integration (iTunes Search/Lookup, MusicBrainz), including rate limiting with
  throttling and retry backoff
- Data quality: cross-source validation, provenance, a typed schema, automated validation tests
- Data pipelines: caching, resumable and idempotent runs, pilot runs, triage queues
- HTTP: CORS, range requests (206), status codes (429, 503, 403), Content-Type
- Binary format parsing: reading MP4 boxes to get duration and codec
- Mobile web: iOS autoplay policy, safe-area insets, touch-target sizing, LAN device testing
- Architecture: separating pure logic from UI, enforced by a lint rule
- Tooling: Vite, TypeScript, Vitest, Oxlint, version pinning, cross-OS line-ending normalization
- Version control workflow: small Conventional Commits, decision log, documented session protocols

## Glossary

| Term | Definition | Where it shows up |
| --- | --- | --- |
| Toolchain | The set of tools used to build software (runtime, package manager, version control) | Node, npm, Git, VS Code |
| LTS (Long-Term Support) | A release line that receives fixes for an extended period | Node 26 "Lithium" |
| Version pinning | Fixing the exact tool version a project requires | `.nvmrc`, `engines`, `devEngines` |
| `devEngines` | package.json field that makes npm check the Node version before install/run | `package.json` |
| Repository (repo) | A project's files plus their full version history | github.com/estone77/album-timeline |
| Public repository | Anyone can view and clone it; only the owner and invited collaborators can push | GitHub repo visibility |
| Remote / `origin` | A copy of the repo hosted elsewhere; `origin` is the default name | GitHub remote |
| Branch / `main` | An independent line of commits; `main` is the primary one | `git init -b main` |
| Commit | A saved snapshot of changes with a message | Git history |
| Push / pull | Upload local commits to the remote / download and merge remote commits | Session protocols |
| Clone | Download a full copy of a repo | SETUP.md |
| Fork | Someone else's copy of your repo under their account; can't change yours | Repo visibility discussion |
| Pull request (PR) | A proposed change that the owner can review and merge | Repo visibility discussion |
| Collaborator | A user granted write access to a repo | Repo visibility discussion |
| Software license | Legal terms for reusing the code; without one, all rights are reserved | Open question |
| Conventional Commits | A commit-message format: `type: description` (feat, fix, docs...) | All commits |
| Noreply email | GitHub-provided address that hides your real email in commits | Per-repo git identity |
| Credential helper | Program that stores Git login credentials (Git Credential Manager, `gh`) | Pushing over HTTPS |
| Line endings (LF / CRLF) | Newline characters: LF on macOS/Linux, CRLF on Windows | `.gitattributes` |
| `.gitattributes` | Per-path Git rules, here forcing LF for text files | Repo root |
| `core.autocrlf` | Machine-level Git setting for line-ending conversion; overridden by `.gitattributes` | Windows Git config |
| EditorConfig | Editor-agnostic file of formatting rules | `.editorconfig` |
| Scaffold | Generate a project's starting structure from a template | `create-vite` react-ts |
| Vite | Build tool and dev server for front-end apps | `vite.config.ts` |
| Dev server | Local server that serves the app during development | `npm run dev` |
| HMR (hot module replacement) | Updating changed code in the browser without a full reload | Vite dev server |
| SPA (single-page application) | A web app that loads one HTML page and updates it with JavaScript | The game |
| Static site | Files served as-is with no application server | Phase 1 |
| Backend | Server-side code and data | Deferred to phase 2 (only if online) |
| Lockfile | Records exact dependency versions for reproducible installs | `package-lock.json` |
| `npm ci` | Clean install exactly from the lockfile | SETUP.md |
| devDependency | A package needed only for development or build | Vitest, Oxlint, TypeScript |
| Linter | Tool that flags errors and style problems in code | Oxlint |
| `no-restricted-imports` | Lint rule that bans specific imports | Keeps `src/game` free of React/UI |
| Type-check | Compile-time verification of types | `tsc -b` in `npm run build` |
| Unit test | An automated test of one small piece of code | `src/data/albums.test.ts` |
| `it.todo` | A placeholder test that is listed but not yet written | Date-rule tests |
| Spike | A time-boxed experiment to answer a technical question before committing | `spikes/` |
| REST API | An HTTP interface where URLs identify resources | iTunes, MusicBrainz, Deezer |
| Endpoint | A specific API URL | `/search`, `/lookup` |
| Query parameter | A `key=value` pair in a URL | `entity=album`, `limit=200` |
| CORS | Browser rule that blocks reading another site's response unless that server allows it | iTunes allows `*`; Deezer doesn't |
| `Access-Control-Allow-Origin` | The response header that grants CORS access | Spike results |
| Rate limiting | A server capping requests per client per time window | iTunes ~20/min (429), MusicBrainz 1/s (503) |
| Throttling | Deliberately spacing your own requests to stay under a rate limit | `probe.mjs` |
| Backoff | Waiting longer after each failed attempt before retrying | `probe.mjs` retries |
| HTTP 206 / range request | Requesting part of a file; Safari needs it for media | Preview checks |
| Content-Type (MIME type) | Header declaring a response's format | `audio/x-m4p` quirk |
| AAC | The audio codec used by iTunes previews | `mp4a` |
| MP4 container / boxes | File format made of nested "boxes" holding metadata and media | `moov`, `mvhd`, `stsd` |
| Fast start | `moov` metadata placed before the audio data so playback can begin before download ends | All 10 previews |
| DRM | Encryption that restricts playback | Checked: previews have none |
| Signed URL / expiring token | A URL with a cryptographic signature and expiry time | Deezer previews (~15 min) |
| User-Agent | Request header identifying the client software | MusicBrainz requests |
| Release group (MusicBrainz) | All editions of one album, with the earliest release date | Date cross-check |
| Reissue / remaster | A later re-release of an album, often with a new date | Date pitfalls |
| Provenance | A record of where each data value came from | `dateSources` |
| Data validation | Automated checks that data meets rules | `validate.ts` |
| ISO 8601 | Standard date format (`YYYY-MM-DD`, `YYYY-MM`) | `released` |
| UTC | The time standard all API timestamps are converted from, to avoid time-zone shifts | `probe.mjs` |
| Slug | A URL-safe text identifier | Album `id` |
| Interface (TypeScript) | A named description of an object's shape | `Album` in `albums.ts` |
| Autoplay policy | Browser rules blocking audio that isn't started by the user | iOS tap-to-play |
| User activation (transient / sticky) | Browser's record that the user interacted; transient expires quickly, sticky lasts for the page | Spike Tests 3–4 |
| `HTMLAudioElement` | The browser's `<audio>` element and its JavaScript API | Shared player |
| Safe-area insets | CSS values for the iPhone notch and home-indicator areas | `index.css` |
| Touch target | The tappable area of a control; Apple recommends at least 44 px | Buttons |
| LAN / network profile | Local network; Windows' Public profile blocks inbound connections, Private allows them | Phone testing |
| Pure function | Output depends only on inputs, with no side effects | Planned game rules |
| Reducer | A pure function `(state, action) => newState` | Planned `src/game/` |
| Authoritative server | The server whose copy of game state is the official one | Phase 2 option |
| Pass-and-play | Multiplayer by handing one device between players | Phase 2 option |
| Realtime backend | A server that pushes state changes to clients instantly | Phase 2 option |
| Idempotent | Safe to run more than once with the same result | Why setup steps weren't re-run |
| Working tree | The files on disk, compared against the last commit | `git status` |
| Upstream tracking branch | The remote branch a local branch compares itself against | `main` ↔ `origin/main` |
| Mojibake | Garbled text from reading a file in the wrong character encoding | PowerShell 5.1 edit, reverted |
| Invariant | A condition that must always hold for data to be valid | Date rule in `validate.ts` |
| Corroboration | Confirming a value against an independent source | iTunes vs MusicBrainz dates |
| Test-driven development (TDD) | Write a failing test first, then the code that makes it pass | Strict date-rule tests |
| Red-green-refactor | TDD cycle: failing test, passing code, then clean up | Date-rule tests |
| Test fixture | Known, controlled data a test runs against | `make()` in `albums.test.ts` |
| Guard clause | An early return that handles an invalid case first | No-sources check in `validate.ts` |
| Lexicographic sort | Sorting by text order; for `YYYY-MM` strings it equals date order | Finding the earliest source month |
| Endless mode | A game with no win state: play continues until a fail condition (3 strikes) | Phase 1 rules |
| Static hosting | A server that only sends prebuilt files; code runs in the visitor's browser | GitHub Pages plan |
| Application server | A server that runs your code on each request, often with a database | Not needed in phase 1 |
| Serverless function | Small server-side code run only when called, billed per use | Option for a future global leaderboard |
| CDN (content delivery network) | Servers worldwide that cache copies of files near visitors | Why static hosting is free |
| `localStorage` | Browser key-value storage that persists per device | Local high scores; picker selections |
| Design tokens | Named design values (colors, fonts, spacing) stored as CSS custom properties | Planned design pass |
| Combobox | A text input with a filtering dropdown of suggestions | Bonus-guess autocomplete |
| Static catalog | A fixed, curated dataset bundled with the app | `albums.json` |
| Client-side shuffle | Randomizing order in the browser rather than on a server | Random draw per game |
| Payload | The data a client downloads for a request | ~50 KB for the album catalog |
| Seed list | The input list a script expands into full records | `curation/seed-albums.json` |
| Migration | Updating existing data to fit a new rule or schema | US-date plan (reverted) |
| Release event (MusicBrainz) | A country + date pair for one edition of an album | US-date plan (reverted) |
| Delimiter | A character sequence used to split text | Cause of the picker bug |
| Truncation | Data silently cut off | Picker bug |
| Smoke test | A quick run checking that something works at all | Picker checks after each edit |
| Regression | Something that worked, broken by a later change | What `npm test` guards against |
| Guard rail | An automated check that runs on every change, not once | `validate.ts` via `npm test` |
| CI (continuous integration) | Running tests automatically on every push | Planned with deploy |
| Nullish coalescing (`??`) | Use a fallback when a value is null/undefined; like SQL `COALESCE` | Note check in `validate.ts` |
| Template literal | A backtick string with `${...}` placeholders | Validation messages |
| Staging area | The set of changes the next commit will include (`git add`) | Commit workflow |
| Here-string | PowerShell multi-line string literal (`@'...'@`) | Commit-message pitfall |
| App execution alias | A Windows stub (e.g. `python.exe`) that opens the Microsoft Store | Python check |
| PATH | The list of folders the shell searches for commands | Python check |
| Exit code | A program's numeric result; 0 usually means success | `winget` returned 20 = no match |
| Stacked bar chart | Bars split into colored segments per category | Pool picker |
| ETL pipeline | Extract data from sources, transform it, load it into a target | Curation script |
| Type stripping | Running TypeScript by deleting the type annotations, with no compile step | `node scripts/curate.ts` |
| Predicate | A function that answers yes/no about its input | `triage()` |
| Triage queue | Items an automated check couldn't settle, set aside for a human | `curation/review.json` |
| Memoization / cache | Storing a result so the same request isn't repeated | `curation/cache/` |
| Resumable run | A long job that continues where it stopped after a crash | Curation script |
| Fuzzy match | Accepting a close-but-not-equal name; here it only ever flags, never accepts | `bestMatch` |
| Pilot run | A small trial run to measure results before the full job | 30-album curation pilot |
| Lucene query syntax | The search syntax MusicBrainz uses; some characters are operators | `lucene()` escaping |
| Phrase query | A quoted search that matches words in order | `artist:"Mumford & Sons"` |
| HTTP 503 | "Service unavailable"; MusicBrainz's response when busy or rate limiting | Pilot fetches |
| Official release status | MusicBrainz's label separating real releases from promos and bootlegs | Earliest-date fix |
| Partial date | A date known only to the month or year (`1975-05`, `1959`) | `dateSources` |
| Placeholder value | A stand-in that looks like data but means "unknown" | iTunes `YYYY-01-01` |
| Transient error | A failure that clears on retry (rate limits, server load) | 60 MusicBrainz 503s in pass 1 |
| Negative cache | Caching a "not found" answer, usually with an expiry | Deliberately not used for MusicBrainz |
| Unicode normalization (NFKD) | Splitting "é" into "e" plus a separate accent mark, so the mark can be removed | `norm()` bug fix |
| False positive | A match or alert that looks right but isn't | Tommy Bolin's *Private Eyes* |
| Guard condition | A check that must pass before an action is allowed | `namesArtist()` in the iTunes fallback |
| Human-in-the-loop | An automated process that hands hard cases to a person | `review.json` |
| Data reconciliation | Comparing records across datasets by a shared key to find missing, extra, or duplicate rows | Checked the 545 selected album IDs against the catalog and both curation files |
| Untracked file | A local file Git hasn't added to version control | The local Codex guide during the handoff check |
| Production build | The optimized files a web server can deliver to players | Vite output in `dist/` |
| MVP (minimum viable product) | The smallest version worth shipping to real users | v1: endless mode, no bonus guesses |
| Critical path | The shortest chain of tasks that must finish before launch | Review page deferred |
| CI/CD | Continuous integration / deployment: test and publish automatically on every push | `.github/workflows/deploy.yml` |
| GitHub Actions | GitHub's built-in automation that runs workflows on events like a push | Deploy workflow |
| Base path | The URL folder a site is served from, which every asset link must include | `/album-timeline/` in `vite.config.ts` |
| Derived state | A value computed during render rather than stored | Best score = max(saved best, score) |
| Fisher–Yates shuffle | An unbiased in-place shuffle | `shuffle()` in `Game.tsx` |
| `noindex` | A meta tag asking search engines not to list a page | Unlisted site |

## Milestone log

| Date | Shipped |
| --- | --- |
| 2026-12-08 | Repository initialized (LF normalization, editor config, Node 26 pin) and pushed to GitHub |
| 2026-12-08 | Vite + React + TypeScript app scaffolded with a mobile app shell, Vitest, and Oxlint, including the game-logic import boundary |
| 2026-12-08 | iTunes Search API spike: probe script, results, Deezer comparison, iPhone test page |
| 2026-12-08 | First 10 curated albums with month-precision release dates cross-checked against MusicBrainz, plus data-quality tests |
| 2026-12-08 | Project docs: CLAUDE.md, STATUS, SETUP, PORTFOLIO |
| 2026-12-09 | iTunes spike completed: all 5 playback tests pass in iPhone Safari |
| 2026-12-09 | Strict release-date rule chosen and specified as 5 unit tests (implementation in progress) |
| 2026-12-29 | Goals revised: phase 1 single-player endless mode with bonus borders; phase 2 multiplayer (10-slot) |
| 2026-12-29 | Pool picker page built (chart, era targets, selectable candidates); 4 rounds of owner refinement |
| 2026-12-29 | Final 545-album pool frozen as `curation/seed-albums.json` |
| 2026-12-29 | Strict release-date rule implemented; all 17 tests pass |
| 2026-12-30 | Curation script built (`scripts/curate.ts`) and piloted on 30 albums: 60% auto-accepted at first, 77% after fixes |
| 2026-12-30 | Date rule extended to partial source dates (`YYYY`, `YYYY-MM`); iTunes `-01-01` placeholders flagged; 33 tests pass |
| 2026-12-30 | Full curation run: 385 accepted, 151 flagged for review; 39 tests pass |
| 2026-12-30 | Verified the Codex handoff on Windows. All 39 tests, lint and the production build passed without code changes. |
| 2026-12-31 | Reconciled all 545 selected album IDs. Found one extra 2019 album in the original catalog before the merge. |
| 2026-12-31 | **v1 shipped:** 395-album catalog merged, endless-mode reducer (436 tests pass), mobile UI, GitHub Pages deploy via Actions |
| 2026-12-31 | **Live in production:** playing on iPhone Safari at estone77.github.io/album-timeline |

## AI-assisted development workflow

I build this project with Claude Code (Anthropic's coding agent) in the desktop app and the
VS Code extension. How I direct and review it:

- **I set the requirements and constraints up front:** game rules, a four-phase roadmap with
  "no rewrite" as a design constraint, iOS Safari as the target, no Spotify (policy), and
  "never trust API release dates blindly".
- **I require verification before commitment:** the data source had to pass a recorded spike
  (API, media format, and CORS checks) and a real-device iPhone playback test, which I ran
  myself.
- **I reshape scope as I learn:** I cut the roadmap from four phases to two, reversed a date
  decision once its cost was clear, and refined the album pool over four rounds in a picker
  page built for that purpose.
- **I write the core rules myself:** for logic that encodes a design decision (e.g. the
  release-date validation rule), I choose the policy, the agent writes tests that pin it down,
  and I implement the function.
- **I redirect mid-task:** partway through the spike I asked for release month as well as year,
  which changed the data model from year to `YYYY-MM`, and led to a MusicBrainz cross-check and
  provenance fields.
- **Decisions stay mine:** the agent presents options and recommendations (repo visibility,
  license, date rules); open decisions are logged in STATUS.md instead of being decided silently.
- **Continuity doesn't depend on chat history:** CLAUDE.md, STATUS.md, and this file carry
  context between sessions, machines, and tools; each session starts with `git pull` and ends
  by updating the docs and pushing.
- **Reviewable output:** small Conventional Commits, each with a descriptive body.
