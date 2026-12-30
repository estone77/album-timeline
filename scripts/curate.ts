// Curation script: drafts albums.json entries from curation/seed-albums.json.
//
//   npm run curate                       full run (~1.5 h, rate limited)
//   npm run curate -- --sample 30        pilot: 30 entries spread evenly across the years
//   npm run curate -- --fetch-only       fill the API cache, skip triage and output
//
// For each seed entry not already in albums.json it:
//   1. finds the artist on iTunes, lists all their albums by artist ID (keyword search ranks
//      tribute albums above originals), picks the matching edition, then the song's track;
//   2. finds the MusicBrainz release group (studio album, exact title, matching artist credit)
//      and reads its first-release-date (earliest release worldwide);
//   3. drafts an Album with `released` = earliest month across both sources, so the strict
//      date rule's first check holds by construction, and `note` blank, so a month conflict
//      fails the second check and is flagged;
//   4. triages it: accepted entries go to curation/accepted.json, the rest to
//      curation/review.json with reasons, candidates, and a suggested note.
//
// Raw API responses (JSON metadata only, never audio) are cached in curation/cache/, so an
// interrupted run resumes where it stopped and a re-run makes no network calls.

import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type { Album } from '../src/data/albums.ts'
import { validateAlbum } from '../src/data/validate.ts'

export interface Seed {
  artist: string
  title: string
  song: string
  genre: string
  approxYear: number
}

/** exact: names match after normalizing; inexact: a fallback guess; none: not found. */
export type MatchQuality = 'exact' | 'inexact' | 'none'

/** Everything triage needs to decide whether a draft can be accepted without review. */
export interface Facts {
  artistMatch: MatchQuality
  albumMatch: MatchQuality
  songMatch: MatchQuality
  hasPreview: boolean
  musicBrainzFound: boolean
  /**
   * iTunes date is January 1st, which iTunes uses as a placeholder when it knows only the year
   * (Surfin' U.S.A.: iTunes 1963-01-01, actual 1963-03-25). Its month can't be trusted.
   */
  itunesPlaceholderDate: boolean
  /** validateAlbum's messages for the draft; empty means the data passes every check. */
  problems: string[]
  /** Year of the drafted `released` month, or null if no source gave a date. */
  releasedYear: number | null
  /** The seed's unverified year, used as a sanity check against wrong-album matches. */
  approxYear: number
}

/**
 * Decide whether a draft is accepted. Returns the reasons it needs owner review;
 * an empty array means auto-accept.
 * Approved rule (2026-12-29): no validation problems, all three matches exact,
 * and the found year within 1 of approxYear.
 */
export function triage(facts: Facts): string[] {
  // Every validator message, verbatim: covers missing previews, dates and month conflicts.
  const reasons = [...facts.problems]
  // Collaborations filed under the first artist come back 'inexact' and are reviewed on purpose.
  for (const field of ['artistMatch', 'albumMatch', 'songMatch'] as const) {
    if (facts[field] !== 'exact') reasons.push(`${field.replace('Match', '')}: ${facts[field]}`)
  }
  if (facts.itunesPlaceholderDate) reasons.push('itunes date is a -01-01 placeholder (year only?)')
  // A null year is already in `problems` (empty dates fail the format checks).
  if (facts.releasedYear !== null && Math.abs(facts.releasedYear - facts.approxYear) > 1) {
    reasons.push(`year ${facts.releasedYear} vs approx ${facts.approxYear}`)
  }
  return reasons
}

// ---------------------------------------------------------------------------
// Names, IDs, matching

/** Lowercase, strip accents and punctuation; "&" counts as "and". */
export const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\./g, '') // "U.S.A." matches "USA"
    .normalize('NFKD') // "é" -> "e" + accent mark...
    .replace(/[\u0300-\u036f]/g, '') // ...then drop the mark, or "Lĕh" becomes "le h"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const withoutThe = (s: string) => norm(s).replace(/^the /, '')

/** Slug used for Album.id: "the" prefix dropped, e.g. "beatles--sgt-pepper-s-lonely-hearts-club-band". */
export const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const albumId = (artist: string, title: string): string => `${slug(artist)}--${slug(title)}`

// Edition and featured-artist labels that don't change the recording. "(Taylor's Version)" and
// "(Live)" are kept on purpose: those are different recordings.
const EDITION = /\b(remaster(ed)?|deluxe|expanded|anniversary|edition|mono|stereo|bonus|legacy|feat|featuring|ft)\b/i

/** Remove edition suffixes: "Abbey Road (Remastered)" -> "Abbey Road", "Money - 2011 Remaster" -> "Money". */
export function stripEdition(name: string): string {
  return name
    .replace(/\s*[([][^)\]]*[)\]]/g, (m) => (EDITION.test(m) ? '' : m))
    .replace(/\s+-\s+.*$/, (m) => (EDITION.test(m) ? '' : m))
    .trim()
}

/**
 * Exact name first, then exact after stripping edition labels (both 'exact'),
 * then a prefix match ('inexact'). Items keep their order, so sort them by preference first.
 */
export function bestMatch<T>(items: T[], name: (item: T) => string, target: string): { item: T | null; quality: MatchQuality } {
  const t = norm(target)
  const exact = items.find((i) => norm(name(i)) === t) ?? items.find((i) => norm(stripEdition(name(i))) === t)
  if (exact) return { item: exact, quality: 'exact' }
  const prefix = items.find((i) => norm(name(i)).startsWith(t))
  return prefix ? { item: prefix, quality: 'inexact' } : { item: null, quality: 'none' }
}

/** Parse as UTC so a timestamp like 1973-03-01T08:00:00Z never shifts a day in a local time zone. */
const isoDate = (s: string | undefined): string => (s ? new Date(s).toISOString().slice(0, 10) : '')

// ---------------------------------------------------------------------------
// HTTP: throttled, retried, cached

const ROOT = new URL('../', import.meta.url)
const CACHE_DIR = new URL('curation/cache/', ROOT)
const ITUNES_GAP_MS = 3500 // Apple documents ~20 calls/minute; stay under it.
const MB_GAP_MS = 1100 // MusicBrainz allows 1 request/second.
// MusicBrainz asks for app name, version and a contact; anonymous agents are throttled harder.
const MB_USER_AGENT = 'album-timeline-curation/0.2 ( https://github.com/estone77/album-timeline )'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function throttled(gapMs: number) {
  let last = 0
  return async () => {
    const wait = last + gapMs - Date.now()
    if (wait > 0) await sleep(wait)
    last = Date.now()
  }
}
const itunesTurn = throttled(ITUNES_GAP_MS)
const mbTurn = throttled(MB_GAP_MS)
let networkCalls = 0

async function fetchWithRetry(url: string, kind: 'itunes' | 'mb'): Promise<unknown> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    await (kind === 'itunes' ? itunesTurn() : mbTurn())
    networkCalls++
    const res = await fetch(url, {
      headers: kind === 'mb' ? { 'User-Agent': MB_USER_AGENT, Accept: 'application/json' } : {},
    })
    // iTunes answers 429 when rate limited, MusicBrainz 503.
    if (res.status === 429 || res.status === 503) {
      const backoff = (kind === 'itunes' ? 15_000 : 3_000) * attempt
      console.warn(`  ${res.status} rate limited by ${kind}, waiting ${backoff / 1000} s (attempt ${attempt})`)
      await sleep(backoff)
      continue
    }
    if (!res.ok) throw new Error(`${kind} ${res.status} for ${url}`)
    return res.json()
  }
  throw new Error(`${kind} kept rate limiting ${url}`)
}

/** GET JSON, from curation/cache/ when this exact URL was fetched before. */
async function getJson<T>(url: string, kind: 'itunes' | 'mb'): Promise<T> {
  const file = new URL(`${createHash('sha1').update(url).digest('hex')}.json`, CACHE_DIR)
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch {
    // Not cached yet.
  }
  const json = await fetchWithRetry(url, kind)
  // MusicBrainz sometimes answers a search with count 0 when overloaded. Don't cache that, or
  // the miss is replayed forever; a later run asks again.
  const emptySearch = kind === 'mb' && (json as { count?: number }).count === 0
  if (!emptySearch) await writeFile(file, JSON.stringify(json))
  return json as T
}

// ---------------------------------------------------------------------------
// iTunes

interface ItunesResult {
  wrapperType: string
  artistId?: number
  artistName?: string
  collectionId?: number
  collectionName?: string
  releaseDate?: string
  trackId?: number
  trackName?: string
  previewUrl?: string
  artworkUrl100?: string
  trackViewUrl?: string
}
const itunes = (path: string) => getJson<{ results: ItunesResult[] }>(`https://itunes.apple.com/${path}`, 'itunes')

/**
 * Does an iTunes artist name contain every word of the seed artist? "Daryl Hall & John Oates"
 * names "Hall & Oates"; "Tommy Bolin" (who also made an album called Private Eyes) does not.
 */
export function namesArtist(itunesName: string, seedArtist: string): boolean {
  const words = new Set(norm(itunesName).split(' '))
  return withoutThe(seedArtist).split(' ').every((w) => words.has(w))
}

async function findItunesArtist(name: string): Promise<{ artist: ItunesResult | null; quality: MatchQuality }> {
  const search = async (term: string) =>
    (await itunes(`search?term=${encodeURIComponent(term)}&entity=musicArtist&limit=5&country=US`)).results
  const hit = (await search(name)).find((a) => norm(a.artistName ?? '') === norm(name))
  if (hit) return { artist: hit, quality: 'exact' }
  // Collaborations ("Ella Fitzgerald & Louis Armstrong") are often filed under the first artist.
  const first = name.split(/\s+(?:&|and|with|feat\.?)\s+|,\s*/i)[0]
  if (first !== name) {
    const h = (await search(first)).find((a) => norm(a.artistName ?? '') === norm(first))
    if (h) return { artist: h, quality: 'inexact' }
  }
  return { artist: null, quality: 'none' }
}

// ---------------------------------------------------------------------------
// MusicBrainz

interface ReleaseGroup {
  id: string
  title: string
  'first-release-date'?: string
  'secondary-types'?: string[]
  'artist-credit'?: { name: string; joinphrase?: string }[]
}

/**
 * Remove characters with meaning in MusicBrainz's Lucene query syntax. A single "&" is kept:
 * only "&&" is an operator, and stripping it broke artists like "Mumford & Sons" (0 results).
 */
export const lucene = (s: string) => s.replace(/&&|[+\-|!(){}[\]^"~*?:\\/]/g, ' ')

/** Secondary types that mean "not the original album". Live albums and mixtapes are allowed. */
const EXCLUDED_SECONDARY = new Set(['Compilation'])

/**
 * Earliest date among the release group's OFFICIAL releases. The group's own
 * first-release-date also counts promos and bootlegs, which made Violator, Californication
 * and Is This It look months early in the pilot. Prefers a full YYYY-MM-DD date.
 */
async function earliestOfficialDate(groupId: string): Promise<string> {
  const dates: string[] = []
  for (let offset = 0, total = 1; offset < total && offset < 500; offset += 100) {
    const page = await getJson<{ 'release-count'?: number; releases?: { date?: string }[] }>(
      `https://musicbrainz.org/ws/2/release?release-group=${groupId}&status=official&fmt=json&limit=100&offset=${offset}`,
      'mb',
    )
    total = page['release-count'] ?? 0
    for (const r of page.releases ?? []) if (r.date) dates.push(r.date)
  }
  return earliestDate(dates)
}

/**
 * Earliest of a mix of full and partial dates ("1959", "1975-05", "1975-05-01"). Partial dates
 * sort before full dates of the same period ("1959" < "1959-10-01"), so the earliest overall
 * wins; a full date is used only if it falls within that same period. Never trade the
 * original's "1959" for a 1997 reissue's full date.
 */
export function earliestDate(dates: string[]): string {
  const sorted = [...dates].sort()
  const earliest = sorted[0] ?? ''
  return sorted.find((d) => d.length === 10 && d.startsWith(earliest)) ?? earliest
}

/**
 * Does a MusicBrainz artist credit name the seed artist? Exact, or the seed artist followed by
 * more words: "Fugees (Refugee Camp)", "Rufus featuring Chaka Khan",
 * "The Mahavishnu Orchestra with John McLaughlin". The title must match exactly as well.
 */
export function creditMatches(credit: string, artist: string): boolean {
  const c = withoutThe(credit)
  const a = withoutThe(artist)
  return c === a || c.startsWith(`${a} `)
}

/** "Otis Blue / Otis Redding Sings Soul" is one album with two titles: either one matches. */
export const titleMatches = (groupTitle: string, title: string): boolean =>
  [groupTitle, ...groupTitle.split(' / ')].some((t) => norm(t) === norm(title))

async function findReleaseGroup(seed: Seed): Promise<{ group: ReleaseGroup | null; officialDate: string; candidates: string[] }> {
  const query = `releasegroup:"${lucene(seed.title)}" AND artist:"${lucene(seed.artist)}" AND primarytype:album`
  const search = async (limit: number) =>
    (
      await getJson<{ 'release-groups'?: ReleaseGroup[] }>(
        `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(query)}&fmt=json&limit=${limit}`,
        'mb',
      )
    )['release-groups'] ?? []
  const credit = (g: ReleaseGroup) => (g['artist-credit'] ?? []).map((c) => c.name + (c.joinphrase ?? '')).join('')
  const secondary = (g: ReleaseGroup) => g['secondary-types'] ?? []
  const isMatch = (g: ReleaseGroup) =>
    titleMatches(g.title, seed.title) &&
    !secondary(g).some((t) => EXCLUDED_SECONDARY.has(t)) &&
    creditMatches(credit(g), seed.artist)
  let groups = await search(10)
  // Self-titled albums ("Santana") can be pushed out of the top 10 by compilations: look deeper.
  if (!groups.some(isMatch)) groups = await search(50)
  // Prefer a studio album (no secondary types), then the earliest date.
  const matches = groups
    .filter(isMatch)
    .sort(
      (a, b) =>
        secondary(a).length - secondary(b).length ||
        (a['first-release-date'] || '9999').localeCompare(b['first-release-date'] || '9999'),
    )
  const group = matches[0] ?? null
  return {
    group,
    officialDate: group ? await earliestOfficialDate(group.id) : '',
    candidates: groups.slice(0, 5).map((g) => `${credit(g)} - ${g.title} (${g['first-release-date'] || '?'})${g['secondary-types']?.length ? ` [${g['secondary-types'].join(', ')}]` : ''}`),
  }
}

// ---------------------------------------------------------------------------
// One seed entry -> draft + facts

export interface Lookup {
  draft: Album
  facts: Facts
  suggestedNote?: string
  candidates: { itunesEditions: string[]; musicBrainz: string[] }
}

export async function lookup(seed: Seed): Promise<Lookup> {
  const [it, mb] = await Promise.all([lookupItunes(seed), findReleaseGroup(seed)])

  const itunesDate = isoDate(it.edition?.releaseDate)
  // Official releases first; the group's first-release-date only if none has a date.
  const mbDate = mb.officialDate || (mb.group?.['first-release-date'] ?? '')
  const months = [itunesDate, mbDate].filter((d) => /^\d{4}-\d{2}/.test(d)).map((d) => d.slice(0, 7))
  const released = [...months].sort()[0] ?? ''

  const draft: Album = {
    id: albumId(seed.artist, seed.title),
    artist: seed.artist,
    title: seed.title,
    released,
    song: seed.song,
    itunes: {
      collectionId: it.edition?.collectionId ?? 0,
      trackId: it.track?.trackId ?? 0,
      previewUrl: it.track?.previewUrl ?? '',
      artworkUrl: (it.track?.artworkUrl100 ?? it.edition?.artworkUrl100 ?? '').replace('100x100bb', '600x600bb'),
      storeUrl: it.track?.trackViewUrl ?? '',
    },
    dateSources: { itunes: itunesDate, musicBrainz: mbDate },
  }

  let suggestedNote: string | undefined
  if (months.length === 2 && months[0] !== months[1]) {
    // Neutral on purpose: in the pilot, the earlier source was not always the right one.
    suggestedNote = `Sources disagree: iTunes ${itunesDate}, MusicBrainz ${mbDate}. Check which is the original release.`
  }

  return {
    draft,
    facts: {
      artistMatch: it.artistMatch,
      albumMatch: it.albumMatch,
      songMatch: it.songMatch,
      hasPreview: Boolean(it.track?.previewUrl),
      musicBrainzFound: Boolean(mb.group),
      itunesPlaceholderDate: itunesDate.endsWith('-01-01'),
      problems: validateAlbum(draft),
      releasedYear: released ? Number(released.slice(0, 4)) : null,
      approxYear: seed.approxYear,
    },
    suggestedNote,
    candidates: { itunesEditions: it.candidates, musicBrainz: mb.candidates },
  }
}

async function lookupItunes(seed: Seed) {
  const none = { edition: null, track: null, albumMatch: 'none' as MatchQuality, songMatch: 'none' as MatchQuality, candidates: [] as string[] }
  const { artist, quality } = await findItunesArtist(seed.artist)
  let artistMatch = quality
  if (!artist) return { ...none, artistMatch }

  // limit=200 is the API's maximum; very prolific artists may not list every album.
  const albums = (await itunes(`lookup?id=${artist.artistId}&entity=album&limit=200&country=US`)).results
    .filter((r) => r.wrapperType === 'collection')
    .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '')) // earliest edition wins ties
  let { item: edition, quality: albumMatch } = bestMatch(albums, (a) => a.collectionName ?? '', seed.title)
  if (albumMatch !== 'exact') {
    // The 200-album list can be filled with singles (Johnny Cash). Fall back to an album search,
    // keeping only results from the same artist ID so tribute albums can't slip in.
    const found = (await itunes(`search?term=${encodeURIComponent(`${seed.artist} ${seed.title}`)}&entity=album&limit=25&country=US`)).results
      .filter((r) => r.wrapperType === 'collection')
      .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''))
    const sameArtist = found.filter((r) => r.artistId === artist.artistId)
    const fallback = bestMatch(sameArtist, (a) => a.collectionName ?? '', seed.title)
    if (fallback.quality === 'exact' || (fallback.item && !edition)) ({ item: edition, quality: albumMatch } = fallback)
    if (albumMatch !== 'exact') {
      // iTunes may file the album under another name ("Hall & Oates" -> "Daryl Hall & John Oates").
      // Accept an exact title from a different artist, but mark the artist inexact so a human
      // confirms it (an exact title alone could be a karaoke or tribute album).
      const named = found.filter((r) => namesArtist(r.artistName ?? '', seed.artist))
      const other = bestMatch(named, (a) => a.collectionName ?? '', seed.title)
      if (other.quality === 'exact') {
        ;({ item: edition, quality: albumMatch } = other)
        artistMatch = 'inexact'
      }
    }
    albums.push(...sameArtist)
  }
  const firstWord = norm(seed.title).split(' ')[0]
  const candidates = albums
    .filter((a) => norm(a.collectionName ?? '').includes(firstWord))
    .slice(0, 8)
    .map((a) => `${a.collectionName} (${isoDate(a.releaseDate)}, id ${a.collectionId})`)
  if (!edition) return { ...none, artistMatch, candidates }

  const tracks = (await itunes(`lookup?id=${edition.collectionId}&entity=song&country=US`)).results.filter(
    (r) => r.wrapperType === 'track',
  )
  const { item: track, quality: songMatch } = bestMatch(tracks, (t) => t.trackName ?? '', seed.song)
  return { edition, track, artistMatch, albumMatch, songMatch, candidates }
}

// ---------------------------------------------------------------------------
// Run

/** n entries spread evenly through the list (the seed is in year order, so this spans the decades). */
export function spread<T>(items: T[], n: number): T[] {
  if (n >= items.length) return items
  return Array.from({ length: n }, (_, i) => items[Math.round((i * (items.length - 1)) / Math.max(n - 1, 1))])
}

async function main() {
  const args = process.argv.slice(2)
  const sampleAt = args.indexOf('--sample')
  const sample = sampleAt >= 0 ? Number(args[sampleAt + 1]) : null
  const fetchOnly = args.includes('--fetch-only')

  const readJson = async <T>(path: string) => JSON.parse(await readFile(new URL(path, ROOT), 'utf8')) as T
  const seeds = await readJson<Seed[]>('curation/seed-albums.json')
  const existing = new Set((await readJson<Album[]>('src/data/albums.json')).map((a) => a.id))
  let todo = seeds.filter((s) => !existing.has(albumId(s.artist, s.title)))
  console.log(`${seeds.length} seed entries, ${seeds.length - todo.length} already in albums.json`)
  if (sample) todo = spread(todo, sample)
  await mkdir(CACHE_DIR, { recursive: true })

  const started = Date.now()
  const accepted: Album[] = []
  const review: unknown[] = []
  for (const [i, seed] of todo.entries()) {
    const label = `[${i + 1}/${todo.length}] ${seed.artist} - ${seed.title}`
    try {
      const r = await lookup(seed)
      if (fetchOnly) {
        console.log(`${label}: fetched`)
        continue
      }
      const reasons = triage(r.facts)
      if (reasons.length === 0) accepted.push(r.draft)
      else review.push({ seed, reasons, facts: r.facts, suggestedNote: r.suggestedNote, candidates: r.candidates, draft: r.draft })
      console.log(`${label}: ${reasons.length ? `REVIEW (${reasons.join('; ')})` : `ok ${r.draft.released}`}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (fetchOnly) console.log(`${label}: ERROR ${message}`)
      else review.push({ seed, reasons: [`error: ${message}`] })
    }
  }

  const minutes = ((Date.now() - started) / 60_000).toFixed(1)
  console.log(`\n${todo.length} entries in ${minutes} min, ${networkCalls} network calls (the rest from cache)`)
  if (fetchOnly) return
  await writeFile(new URL('curation/accepted.json', ROOT), JSON.stringify(accepted, null, 2) + '\n')
  await writeFile(new URL('curation/review.json', ROOT), JSON.stringify(review, null, 2) + '\n')
  console.log(`Accepted ${accepted.length}, flagged ${review.length}. Wrote curation/accepted.json and curation/review.json`)
}

if (import.meta.main) await main()
