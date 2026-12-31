# Status

**Last updated:** 2026-12-31 (session 7)
**Current phase:** 1 (single player). Endless mode built and deploying to GitHub Pages:
https://estone77.github.io/album-timeline/ (unlisted; share by link only).

## Where we left off

Session 3 (2026-12-29): goals revised (see Goals, Roadmap, decision log). Single player is
phase 1 (endless mode, local high score, gold/platinum bonus borders); the 10-slot timeline
moves to phase 2 (multiplayer). Release dates stay "earliest worldwide" (a US-date switch was
considered and reverted). The album pool is final: 545 albums in `curation/seed-albums.json`,
chosen in the pool picker (`docs/pool-picker.html`; private artifact
https://claude.ai/artifact/7DrpAE1SihLKY84Czz3k9V). The strict date rule is implemented; all
17 tests pass.

Session 4 (2026-12-30): curation script built (`scripts/curate.ts`), piloted on 30 albums, then
run over all 536 remaining seed albums: **385 auto-accepted** (`curation/accepted.json`), **151
flagged** (`curation/review.json`, each with reasons, candidates and a suggested note). Partial
source dates are now allowed and iTunes `-01-01` dates are flagged (decision log). 39 tests pass.

Session 5 (2026-12-30): verified the Codex handoff on Windows with Node 26.15.1. All 39 tests,
lint and the production build passed. The local `AGENTS.md` matches `CLAUDE.md` except for the
app name. It was untracked at verification time, so check for it on the Mac.

Session 6 (2026-12-31): matched the saved files by album ID. All 545 selected albums appear
exactly once across the three files. Nine are already in `src/data/albums.json`, 385 are in
`curation/accepted.json`, and 151 are in `curation/review.json`. All 39 tests passed.
The tenth existing album, Billie Eilish's *When We All Fall Asleep, Where Do We Go?* (2019),
is outside the selected pool. A merge that only skips duplicate IDs would leave 546 albums.

Session 7 (2026-12-31): shipped the MVP. `npm run curate:merge` merged the 385 accepted albums
into `albums.json` (395 in total, including the extra 2019 album). The endless-mode reducer is in
`src/game/endless.ts` (12 tests) and the UI is in `src/ui/`. A GitHub Actions workflow tests, lints, builds and
deploys every push to `main`. 436 tests pass. Bonus guesses and the 151 flagged albums are not in v1.

Pages enabled (Source: GitHub Actions) and the deploy succeeded. **Live and confirmed on the owner's iPhone
2026-12-31.**

**Next:** gather play-test feedback from friends, then bonus guesses (decide open questions 6–9) and
the review page for the 151 flagged albums (5b).

Notes for picking up:
- **Windows:** if PowerShell blocks `npm.ps1`, use `npm.cmd test`, `npm.cmd run lint` and
  `npm.cmd run build`. The test launcher in `scripts/vitest.ts` now uppercases the drive
  letter automatically so Vitest loads its runner only once.
- **MusicBrainz 503s:** heavy on 2026-12-29/30 even at 1 request/1.1 s ("server is currently
  busy"); it can also return an empty 200 under load. The script now sends a User-Agent with
  the repo URL as contact (owner approved). Run the full curation at an off-peak hour.
- **Curation results (full run):** 151 flags = 40 iTunes `-01-01` placeholders, 35 month
  conflicts, 27 MusicBrainz no-match, 25 song not found/inexact, 12 iTunes album not found,
  5 inexact album titles, 3 artist inexact, 3 iTunes artist not found (ABC, Wide Open Spaces,
  Elephunk: seed artist fixes), 1 rate-limit error (Morning Glory: re-run picks it up). Known seed
  fixes: At San Quentin's title is "Johnny Cash at San Quentin"; Catch a Fire was credited to
  "The Wailers"; Garth Brooks is not on iTunes (No Fences needs a replacement).
- **Re-running curation:** `npm run curate` re-uses `curation/cache/` (gitignored, so a fresh
  machine refetches: ~1.7 h). Empty MusicBrainz searches are not cached, so each run re-asks
  ~25 searches (a few minutes). The cache isn't committed, so run the merge on the machine that
  holds it, or re-run there first.
- The first `git push` needs a GitHub sign-in through Git Credential Manager, which can't
  prompt from Claude's non-interactive shell. Run the push in the Terminal panel. After one
  sign-in, credentials are stored and later pushes work from anywhere.

## Goals

### Phase 1: single player (endless mode)

- Place albums in order of original release (earliest worldwide) on a timeline that keeps growing. The player starts
  with one album placed. Each turn shows a new album (artwork + a 20 s or longer clip of a
  well-known song) to place.
- A wrong placement is a strike. The run continues until **3 strikes**. Score = albums
  placed correctly. The best score is saved as a **local high score** (per device).
- Albums released in the **same month** can go in either order.
- **Bonus guesses:** for each album, the player may name the **artist** and, separately, the
  **song**. A correct artist earns a **gold border** on that album in the timeline; a correct
  song earns a **platinum border**. The two are independent: naming the song does not credit
  the artist. Neither answer is revealed while the other is being guessed. Answer fields
  autocomplete from a dropdown as the player types.
- **Album pool:** a static catalog of 545 curated albums (`albums.json`), released
  1950–2016, weighted toward 1965–2000, with only a small share of 2008–2016 pop and 2010–2016
  rap. Each game shuffles the catalog and draws at random; genre and decade filters come later.
- Deployed as a static site on a free hosting tier, so friends can play from a link in
  iPhone Safari. Mobile-first; iPhone / iOS Safari is the main target.

### Phase 2: multiplayer

- A fixed **10-slot timeline**: the first player to fill 10 slots wins; 3 strikes and you're
  out. Format (pass-and-play on one device, or live online across devices) not yet decided.
  Game rules stay pure logic in `src/game/` so they can move behind a server if needed.

## Roadmap

1. **Single player**, built and played locally. *(current)*
   - ~~Deploy to free static hosting~~ Done 2026-12-31 (GitHub Pages); share the link with friends.
   - Bonus guesses (gold/platinum borders), after open questions 6–9.
   - Visual design pass, led by the owner, editing design tokens (CSS custom properties).
2. **Multiplayer** with the 10-slot timeline. Later.

## Next steps

1. ~~Finish the spike on the iPhone.~~ Done 2026-12-09: all 5 tests pass.
2. ~~Implement the strict date rule~~ Done 2026-12-29 (all 17 tests pass). Was: `checkReleasedAgainstSources` (`src/data/validate.ts`,
   marked `TODO(human)`): two `if` checks that push a message when `released !== earliest`, and
   when `sourcesDisagree` with a blank `note`. Done when all 17 tests in `npm test` pass.
3. ~~**Choose the album pool**~~ Done 2026-12-29: 545 albums in `curation/seed-albums.json`. Chosen in the pool picker (`docs/pool-picker.html`; private artifact copy:
   https://claude.ai/artifact/7DrpAE1SihLKY84Czz3k9V). Owner refines the candidate list, then we freeze it as a seed list.
4. ~~Turn the probe into a curation script~~ Built 2026-12-30 (`npm run curate`; pilot 21/30 auto-accepted). Was: given artist + album + song, draft an `albums.json`
   entry (IDs, preview, artwork, source dates). Auto-accept when iTunes and MusicBrainz agree on
   the month; flag only conflicts and missing previews for owner review.
5. ~~Run the script over the seed list~~ Done 2026-12-30: 385 accepted, 151 flagged.
   - 5b. Build a review page for `curation/review.json`: each flag with its reasons, candidates,
     and one-click "accept with note" / edit; output fixed entries.
   - 5c. Merge accepted + reviewed entries into `albums.json` (`npm run curate:merge`, built
     2026-12-31; accepted entries merged, reviewed ones still to come). Check the result against the selected pool, including the extra 2019 album noted
     above, then run `npm test`.
6. Decide the bonus-guess open questions (6–9 below).
7. ~~Plan the game state model, then build the single-player UI.~~ Done 2026-12-31 (endless mode, no bonus guesses).

## Open questions

1. ~~**Apple's Search API terms.**~~ Decided 2026-12-31: attribute and keep unlisted (see the decision log). They allow previews and artwork "only to promote store
   content and not for entertainment purposes", require a store badge/link near each
   preview, "provided courtesy of iTunes" attribution, and streaming only (no download or
   cache). A game is entertainment, so this is a gray area. Decide before deploying: add the
   badge/link and attribution to the game UI and share the link only with friends (unlisted),
   or find licensed audio.
2. ~~Which country's release counts?~~ Decided 2026-12-29: earliest worldwide (US considered and reverted).
3. ~~Same-month ties.~~ Decided 2026-12-29: either order is correct.
4. **License.** The repo is public with no license (all rights reserved). Add MIT if you want
   others to be able to reuse the code.
5. ~~**Host**~~ Decided 2026-12-31: GitHub Pages. Was: (GitHub Pages, Cloudflare Pages, Netlify). Leaning GitHub Pages: the repo is
   already there.
6. **Artwork gives answers away.** Many covers print the artist name, and title-track songs
   share the album title. Hide or blur the artwork until both guesses are made, or accept it?
7. **Guess timing and strikes.** Are guesses made before or after placing? Can a wrongly
   placed (discarded) album still earn a border, given it never appears in the timeline?
8. **Do borders score points?** Cosmetic only, or bonus points toward the high score?
9. **Answer matching.** Recommended: the player must pick from the autocomplete dropdown and
   the pick is compared by ID (no fuzzy text matching). Should the dropdown list only the
   pool's artists and songs, or add decoys so it doesn't narrow the answer too much?
   Note: song titles repeat across albums ("Crazy": Patsy Cline and Gnarls Barkley), so a song
   guess must be checked against the album being played, not looked up across the pool.
10. **Song year vs album year.** The owner said "songs between 1950 and 2016"; the pool was
   filtered by album release year (what the timeline sorts on). Confirm that's what was meant.

## Spike: iTunes Search API (2026-12-08)

**Question:** can the iTunes Search API supply artwork and 20 s+ previews for curated albums,
with no login, subscription, or Apple Music app, and do they play in iOS Safari? Is Deezer or
another source better?

**Method:** `npm run spike:itunes` ([probe.mjs](../spikes/itunes/probe.mjs), raw output in
[results.json](../spikes/itunes/results.json)) on 10 albums from 1967 to 2019, plus the
tap-to-play page at `/spikes/audio/` on desktop Chromium and an iPhone.

### Results: API and media (automated)

| Check | Result |
| --- | --- |
| Auth needed | None: plain HTTPS GET, no API key, no login |
| Albums matched | 10 / 10 (after switching from keyword search to artist-ID lookup) |
| Previews found | 10 / 10 |
| Preview format | AAC (`mp4a`) in an MP4 container, 30.02 s each, no DRM, `moov` box first (fast start) |
| HTTP range requests | Supported (206 Partial Content), which Safari requires for media |
| CORS | `Access-Control-Allow-Origin: *` on the API, preview files, and artwork: callable from the browser |
| Preview URL stability | Plain URLs, no expiry token; a live lookup in the browser returned the same URL as stored |
| Artwork | 600×600 JPEG by editing the size in the URL (`100x100bb` → `600x600bb`) |
| Rate limit | ~20 calls/min documented; HTTP 429 seen even at low volume. Probe throttles to 1 call / 3.5 s |
| Content-Type quirk | Server labels previews `audio/x-m4p` (normally "protected"), but files are unprotected AAC |

### Results: release dates

- **Reissues are common.** 8 of 36 iTunes releases whose title starts with a seed album's title
  carry a different year: *1989 (Taylor's Version)* 2023, *Thriller 40* 2022,
  *Rumours (Live)* 2023, and others. Picking the exact-title edition got the right year for all 10.
- **Song dates are not album dates.** For 4 of 10 songs, the track's `releaseDate` is the
  single's date (e.g. "Smells Like Teen Spirit" 1991-09-10 vs *Nevermind* 1991-09-24).
  Only album (collection) records are used for dates.
- **Month cross-check (iTunes vs MusicBrainz):** 9 / 10 agree on the month. The exception is
  Sgt. Pepper: iTunes has the US date (1967-06-01), MusicBrainz the UK date (1967-05-26).
  Exact days differ in 5 / 10, so `released` is stored at month precision.

### Results: Deezer (comparison)

- API sends **no `Access-Control-Allow-Origin` header**: a browser can't call it directly.
- Preview URLs carry a signed expiry token valid for **~15 minutes**; a tampered token returns 403.
  URLs can't be stored in a JSON file, so every play needs a fresh API call through a server-side proxy.
- Deezer's developer FAQ says commercial use requires a commercial agreement.

### Results: playback

| Test | Desktop Chromium | iPhone Safari |
| --- | --- | --- |
| 1. Tap ▶ plays; full 30 s | Pass (30.0 s) | Pass |
| 2. Plays with phone on silent | n/a | Pass |
| 3. Delayed play (3 s, no tap) on the already-unlocked element | Pass | Pass |
| 4. Delayed play (3 s, no tap) on a new element | Pass (Chrome's sticky activation) | Pass |
| 5. Live API call from the browser (CORS) | Pass | Pass |

iPhone column run by the owner on 2026-12-09.

### Conclusion

**Use the iTunes Search API** (adopted; iPhone playback confirmed 2026-12-09: all 5 tests pass, so tap-to-unlock plus reusing one audio element is the confirmed iOS pattern). It meets every technical requirement for a static site with no
backend: no auth, CORS-enabled, stable URLs that can live in `albums.json`, 30 s AAC previews
that Safari supports natively. Deezer is worse for this architecture (no CORS, 15-minute URLs
would force a proxy server). Spotify is ruled out by policy. The real risk is Apple's
promotional-use terms (open question 1), not the technology.

## Decision log

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-08 | Vite + React + TypeScript static site; add Vitest and Oxlint | Agreed with the proposal: no server needed until phase 4; Vitest shares Vite's config; Oxlint is create-vite's default |
| 2026-12-08 | Keep the GitHub repo public; no license yet | Visible to interviewers; only the owner can push. License deferred (open question 4) |
| 2026-12-08 | Git identity per repo, GitHub noreply email | Keeps personal email out of public history; doesn't affect work repos |
| 2026-12-08 | LF line endings via `.gitattributes` (`* text=auto eol=lf`) | Windows PC + Mac: consistent files and clean diffs regardless of `core.autocrlf` |
| 2026-12-08 | Pin Node 26 LTS: `.nvmrc` + `engines` + `devEngines` | `devEngines` makes npm refuse to install or run on the wrong version (tested) |
| 2026-12-08 | iTunes Search API for artwork and previews | Spike results above |
| 2026-12-08 | Store `released` as `YYYY-MM`, earliest worldwide release; keep iTunes and MusicBrainz dates in `dateSources`; explain conflicts in `note` | User asked for month as well as year; sources disagree on days; provenance makes every date auditable |
| 2026-12-08 | Find albums by iTunes artist-ID lookup, not keyword search | Keyword search ranked tribute albums above the originals and missed 2 of 10 |
| 2026-12-09 | Strict date rule: `released` must equal the earliest month in `dateSources`; a `note` is required when sources disagree | Enforces the "earliest worldwide" convention in code, not just in docs. Trade-off: a curator who knows an earlier date than both sources must add a third source |
| 2026-12-08 | Game rules will live in `src/game/` as pure logic; lint rule forbids React/UI imports there | Phase 2 (multiplayer) can run the same rules on a server without a rewrite |
| 2026-12-29 | Phase 1 = single player, endless mode (play until 3 strikes, high score); free static hosting | Owner's goal: share a link with friends on iPhone |
| 2026-12-29 | Phase 2 = multiplayer with the 10-slot timeline; replaces the old phases 2–4 (pass-and-play, hosting, live multiplayer) | Owner's call: ship single player first, multiplayer later |
| 2026-12-29 | High scores stored locally (per device, `localStorage`) | No backend needed in phase 1 |
| 2026-12-29 | Same-month releases: either order is correct | Dates are stored at month precision, so the game can't know which came first |
| 2026-12-29 | `released` = US release month (replaces "earliest worldwide") | Owner's call. Requires a US-specific date source (next steps 2) |
| 2026-12-29 | Reverted: `released` stays the earliest worldwide month | Simplest method: one MusicBrainz field, one request per album; the data and tests already use it. US dates needed per-edition country filtering |
| 2026-12-29 | Album pool = static curated catalog; each game shuffles it and draws at random | No API returns "well-known albums"; live fetches would bring unchecked reissue dates and hit rate limits. A bundled JSON file loads instantly and costs nothing to host |
| 2026-12-29 | Pool target ~300 albums, 1950–2016, weighted to 1965–2000; pop 2008–16 and rap 2010–16 kept small | Owner's taste; avoids "greatest albums" lists that over-weight recent pop and rap |
| 2026-12-29 | Pool target raised to 500; no country albums (folk kept); all first-round alternates included; +15 pop, +12 jazz (1968–82, leaning fusion) | Owner refinement in the pool picker, round 1 |
| 2026-12-29 | Round 2: country restored; round-1 pop additions removed; 15 pop albums from 1997–2016 added (pool now 521) | Owner refinement in the pool picker |
| 2026-12-29 | Round 3: owner selected 24 alternates (pool now 545) | Owner refinement in the pool picker |
| 2026-12-29 | Pool final at 545 albums; frozen as `curation/seed-albums.json` (artist, album, song, genre, approximate year), separate from the picker page | Owner's call. A data-only file can be edited and diffed without risk of breaking page code |
| 2026-12-29 | No per-album owner review: auto-accept when sources agree on the month, review only flagged conflicts | Owner doesn't want to review 300 entries; the spike showed ~90% of months agree |
| 2026-12-29 | Bonus guesses: artist (gold border) and song (platinum border), guessed independently, autocomplete dropdown | Owner's feature request; details in open questions 6–9 |
| 2026-12-29 | Curation script (`scripts/curate.ts`, `npm run curate`): auto-accept only when `validateAlbum` returns no problems, the artist, album and song matches are all exact, and the found year is within 1 of the seed's `approxYear`; everything else goes to `curation/review.json` with reasons | Owner approved. Two sources that agree confirm a date, not the album: the match and year checks catch a wrong-album match |
| 2026-12-29 | Curation drafts go to `curation/accepted.json` and `review.json`, never straight into `albums.json`; raw API JSON cached in `curation/cache/` (gitignored) | A re-run is idempotent and an interrupted run resumes. Only metadata is cached, never preview audio (Apple's terms) |
| 2026-12-29 | Pilot run of 30 albums, spread evenly across the years, before the full ~1.5 h run | Owner's call: see the flag rate before spending the full run |
| 2026-12-30 | MusicBrainz date = earliest date among the release group's OFFICIAL releases, not the group's `first-release-date` | The group date counts promos: Violator, Californication and Is This It came out months early in the pilot |
| 2026-12-30 | `dateSources` may hold partial dates (`YYYY`, `YYYY-MM`). Periods agree when one contains the other; `released` must be a month some source reports, and no source may point earlier | Owner's call. MusicBrainz often knows only the year for pre-1980 albums; the full-date rule flagged albums that both sources agree on |
| 2026-12-30 | Flag iTunes `YYYY-01-01` dates for review | Owner's call. iTunes uses January 1st as a year-only placeholder (Surfin' U.S.A.: 1963-01-01, actual 1963-03-25) |
| 2026-12-30 | Never cache an empty MusicBrainz search; search 50 deep when the top 10 has no match | MusicBrainz returns count 0 under load (22 cached misses found); compilations push self-titled albums out of the top 10 |
| 2026-12-30 | iTunes fallback may take an exact title from a differently named artist only if that name contains every word of the seed artist, and always marks the artist inexact (review) | "Hall & Oates" is "Daryl Hall & John Oates" on iTunes; the word check blocked Tommy Bolin's album of the same title |
| 2026-12-30 | Commit `curation/accepted.json` and `review.json` | The review list must be reachable from both machines |
| 2026-12-31 | Launch v1 with the 395 ready albums and no bonus guesses; the 151 flagged albums and the borders follow | Owner's call: something in production today |
| 2026-12-31 | Host on GitHub Pages, deployed by GitHub Actions on every push to `main` (tests and lint gate the deploy) | Free, and the repo is already there |
| 2026-12-31 | Apple terms: 'Listen on Apple Music' link and 'courtesy of iTunes' next to each preview; site unlisted (`noindex`) and shared only with friends | Owner's call (open question 1) |
| 2026-12-31 | The reducer takes a pre-shuffled deck; shuffling and the high score live in the UI | Keeps `src/game` deterministic and testable |
