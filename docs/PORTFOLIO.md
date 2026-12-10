# Album Timeline: project write-up

A running record for presenting this project. Everything here was actually built or decided;
dates are in the milestone log. Status as of 2026-12-08: setup and data-source validation done,
gameplay not yet built.

## Summary

**Elevator pitch:** A mobile web game where you hear a song, see the album cover, and place the
album on a timeline in order of original release.

Album Timeline is a mobile-first single-page application (SPA) targeting iOS Safari, built with
Vite, React, and TypeScript as a static site. Artwork and 30-second previews come from the
iTunes Search API, while release dates come from a curated, version-controlled JSON dataset that
is cross-checked against MusicBrainz, because API dates are unreliable for reissues and regional
releases. The game rules are designed as pure logic, isolated from the UI, so a later phase can
move them behind a realtime multiplayer backend without a rewrite.

## Tech stack and architecture

| Layer | Choice | Reasoning |
| --- | --- | --- |
| Build tool / dev server | Vite 8 | Fast dev server with hot module replacement; static `dist/` output; `--host` serves on the LAN for real-device testing |
| UI | React 19 | Component model; game state fits a reducer pattern that can later run on a server |
| Language | TypeScript 7 | Typed data schema and game state; strict checks are on by default in TS 7 (verified: implicit `any` and `null` errors), and `noUnusedLocals`/`noUnusedParameters` catch dead code at compile time |
| Testing | Vitest 5 | Shares Vite's config; tests pure logic and data quality without a browser |
| Linting | Oxlint | create-vite's default; also enforces an architectural boundary (below) |
| Runtime | Node 26 LTS | Pinned with `.nvmrc`, `engines`, and `devEngines` (npm refuses other versions) |
| Hosting | None yet (static site) | No backend needed until live multiplayer (phase 4) |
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
  CORS support lets the browser call it directly. A backend is deferred to phase 4, when
  multiplayer state must be shared across devices.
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
  Specified test-first (tests written 2026-12-09; implementation in progress).
- **Game state as a pure reducer (planned).** A pure function is deterministic and testable,
  and the same code can run in the browser (phases 1–3) or on an authoritative server (phase 4).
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
- *Situation:* the game needs 20 s+ clips with no login or subscription, and no backend until
  phase 4.
- *Task:* verify a source before building on it, including iOS Safari playback.
- *Action:* wrote a probe that checks auth, CORS headers, HTTP range support, and the audio
  format by parsing the MP4 header from a 64 KB range request (no full download, per Apple's
  terms), and compared Deezer on the same checks; built a tap-to-play test page for the iPhone.
- *Result:* iTunes passed every automated check (30.02 s AAC, 206 range support, CORS `*`,
  stable URLs); Deezer failed on CORS and 15-minute URL expiry. On a real iPhone, all 5
  playback tests passed (including silent mode and delayed play on an unlocked element),
  confirming the tap-to-unlock, single-audio-element pattern.

## Skills and concepts demonstrated

- REST API integration (iTunes Search/Lookup, MusicBrainz), including rate limiting with
  throttling and retry backoff
- Data quality: cross-source validation, provenance, a typed schema, automated validation tests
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
| Static site | Files served as-is with no application server | Phases 1–3 |
| Backend | Server-side code and data | Deferred to phase 4 |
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
| Authoritative server | The server whose copy of game state is the official one | Phase 4 plan |
| Pass-and-play | Multiplayer by handing one device between players | Phase 2 |
| Realtime backend | A server that pushes state changes to clients instantly | Phase 4 |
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

## AI-assisted development workflow

I build this project with Claude Code (Anthropic's coding agent) in the desktop app and the
VS Code extension. How I direct and review it:

- **I set the requirements and constraints up front:** game rules, a four-phase roadmap with
  "no rewrite" as a design constraint, iOS Safari as the target, no Spotify (policy), and
  "never trust API release dates blindly".
- **I require verification before commitment:** the data source had to pass a recorded spike
  (API, media format, and CORS checks) and a real-device iPhone playback test, which I ran
  myself.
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
