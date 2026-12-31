# Album Timeline: project guide

Mobile web game: place albums on a timeline in order of original release.
Phase 1 (current): single player, endless mode (3 strikes, local high score), bonus borders for
naming the artist (gold) or song (platinum). Phase 2 (later): multiplayer on a 10-slot timeline.
Primary target: iPhone / iOS Safari. Roadmap and status live in `docs/STATUS.md`.

## Stack

- Vite 8 + React 19 + TypeScript 7. Static site; no backend in phase 1.
- Vitest (unit tests), Oxlint (linter).
- Node 26 LTS, pinned by `.nvmrc` and `devEngines` in package.json (npm refuses other versions).
- Data: iTunes Search API (artwork, 30 s previews) + curated `src/data/albums.json`.
  Never use the Spotify API: its developer policy prohibits games.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci` | Clean install from package-lock.json (use on a fresh clone) |
| `npm run dev` | Dev server on http://localhost:5173 |
| `npm run dev:lan` | Dev server on the local network, for testing on the iPhone |
| `npm test` | Vitest, once (`npm run test:watch` to re-run on save) |
| `npm run lint` | Oxlint |
| `npm run build` | Type-check, then production build into `dist/` |
| `npm run curate` | Draft `albums.json` entries from the seed list (`-- --sample 30` for a pilot; ~1.7 h in full) |
| `npm run curate:merge` | Merge `curation/accepted.json` into `src/data/albums.json` (validated, sorted by ID) |
| `npm run spike:itunes` | Re-run the iTunes/MusicBrainz probe (rate-limited, ~2 min) |

## Layout

- `src/game/`: pure game rules (`endless.ts`) as a reducer, `(state, action) => state`. No React,
  DOM, or UI imports (Oxlint enforces this), so phase 2 (multiplayer) can run the same code on a server.
- `src/ui/`: React components (`Game.tsx`) and the shared audio hook.
- `.github/workflows/deploy.yml`: test, lint, build, deploy to GitHub Pages on every push to `main`.
  Live (unlisted): https://estone77.github.io/album-timeline/
- `src/data/`: `albums.json` (curated source of truth), `albums.ts` (types), `validate.ts` (data-quality checks).
- `curation/`: `seed-albums.json`, the final 545-album pool (artist, album, song, genre, approximate
  year; years unverified). The curation script writes `accepted.json` and `review.json` here
  and caches API responses in `curation/cache/` (gitignored).
- `scripts/`: Node scripts run with npm (`curate.ts`: the curation script). Node 26 runs `.ts` directly.
- `spikes/`: experiments and their recorded results. Not part of the production build.
- `docs/`: STATUS, SETUP, PORTFOLIO.

## Conventions

- **Release dates:** `released` is the ORIGINAL release month, ISO 8601 `YYYY-MM`, earliest
  release worldwide (a US-date switch was considered and reverted on 2026-12-29). Never copy an API date unchecked: cross-check iTunes against MusicBrainz,
  keep both dates in `dateSources` (ISO 8601 at the source's precision: `YYYY-MM-DD`, or
  partial `YYYY-MM` / `YYYY` when that's all a source knows), and explain any conflict in `note`.
  An iTunes date of `YYYY-01-01` is usually a year-only placeholder: never trust its month.
- **Apple terms:** stream previews only (never download or cache the audio). Show a
  "Listen on Apple Music" link and "provided courtesy of iTunes" attribution near previews.
- **iOS audio:** start playback from a tap; reuse one `HTMLAudioElement`. See STATUS.md spike results.
- **Line endings:** LF everywhere, enforced by `.gitattributes`.
- **Commits:** small, Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`, plus
  `spike:` for experiments). Git identity is set per repo (GitHub noreply email).
- **Plan before coding anything non-trivial.** Record decisions in the STATUS.md decision log.

## Protocols

- **Start of session:** `git pull`, then read `docs/STATUS.md`.
- **End of session:** update `docs/STATUS.md` and `docs/PORTFOLIO.md` (including the glossary
  and milestone log), commit, push.
- **Whenever goals, rules, stack, or conventions change:** update `README.md` and this file in
  the same commit, not just STATUS.md.
- Nothing important lives only in chat history or on one machine: the user works from a
  Windows PC and a Mac, in both the Claude desktop app and the VS Code extension.

## How to respond (teaching format, every response)

The user is a data analyst and developer (comfortable with SQL and full-stack basics) who
wants to learn the correct terminology while building.

1. Start with a **Key terms:** line: the relevant technical terms in bold, comma separated.
2. Then the breakdown: what you did or propose, bolding each term the first time it appears,
   with a one-line plain-English definition for any term new to this project
   (check the glossary in `docs/PORTFOLIO.md`).
3. Keep it tight. No lectures. If a concept deserves more depth, offer it in one line.
4. Use the precise industry term, never a simplified substitute.
