# Status

**Last updated:** 2026-12-09
**Current phase:** 1 (solo play, local only). Setup complete; no gameplay built yet.

## Where we left off

Session 2 (2026-12-09): the iTunes spike is complete (iPhone playback passes all 5 tests).
The strict date rule was chosen and written as 5 tests. **`npm test` currently shows 3 failing
tests on purpose** (TDD "red" step): they pass once the `TODO(human)` in
`checkReleasedAgainstSources` (`src/data/validate.ts`) is filled in. Next session starts at
**Next steps** item 2.

Notes for picking up:
- The first `git push` needs a GitHub sign-in through Git Credential Manager, which can't
  prompt from Claude's non-interactive shell. Run the push in the Terminal panel. After one
  sign-in, credentials are stored and later pushes work from anywhere.

## Goals

Place albums in order of original release on a 10-album timeline. The player starts with one
album placed. Each turn shows a new album (artwork + a 20 s or longer clip of a well-known song)
to place. A wrong placement is a strike; 3 strikes ends the game; filling 10 slots wins.
Mobile-first; iPhone / iOS Safari is the main target.

## Roadmap

Build in order. Design so later phases don't need a rewrite.

1. **Solo play**, running locally. *(current)*
2. **Pass-and-play** multiplayer on one shared device.
3. **Hosted online** for free (static hosting).
4. **Live online multiplayer** across devices. Game rules (pure logic in `src/game/`) move
   behind a realtime backend.

## Next steps

1. ~~Finish the spike on the iPhone.~~ Done 2026-12-09: all 5 tests pass.
2. Implement the strict date rule in `checkReleasedAgainstSources` (`src/data/validate.ts`,
   marked `TODO(human)`): two `if` checks that push a message when `released !== earliest`, and
   when `sourcesDisagree` with a blank `note`. Done when all 17 tests in `npm test` pass.
3. Decide open questions 1–3 below (they shape the data and the rules).
4. Turn the probe into a curation script: given artist + album + song, draft an `albums.json`
   entry (IDs, preview, artwork, both source dates) for human review.
5. Grow `albums.json` well past 10. One game draws at most 12 albums (1 starting + 9 correct
   + 2 strikes, assuming a wrongly placed album is discarded), so replayability needs a much
   larger pool.
6. Plan the game state model (types + reducer in `src/game/`), then build the solo-play UI.

## Open questions

1. **Apple's Search API terms.** They allow previews and artwork "only to promote store
   content and not for entertainment purposes", require a store badge/link near each
   preview, "provided courtesy of iTunes" attribution, and streaming only (no download or
   cache). A game is entertainment, so this is a gray area. Fine for private local play
   (phases 1–2). Decide before phase 3 (public hosting): add the badge/link and attribution
   to the game UI and accept the risk, keep the hosted game unlisted/private, or find
   licensed audio.
2. **Which country's release counts?** Current rule: the earliest release anywhere in the world
   (matches MusicBrainz "first release date"). Alternative: the US release (matches iTunes).
   Example: Sgt. Pepper is 1967-05 by the first rule, 1967-06 by the second.
3. **Same-month ties.** If two albums share a release month, is either order correct?
4. **License.** The repo is public with no license (all rights reserved). Add MIT if you want
   others to be able to reuse the code.
5. **Phase 3 host** (GitHub Pages, Cloudflare Pages, Netlify) and **phase 4 realtime backend**:
   not needed yet.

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
| 2026-12-08 | Game rules will live in `src/game/` as pure logic; lint rule forbids React/UI imports there | Phase 4 can run the same rules on a server without a rewrite |
