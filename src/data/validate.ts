import type { Album } from './albums.ts'

const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
/** A full ISO 8601 date, or a partial one (year-month or year) when a source knows no more. */
const SOURCE_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/

/** Data-quality checks for one album. An empty array means it passes. */
export function validateAlbum(album: Album): string[] {
  const problems: string[] = []
  if (!YEAR_MONTH.test(album.released)) problems.push(`released "${album.released}" is not YYYY-MM`)
  for (const field of ['artist', 'title', 'song'] as const) {
    if (!album[field].trim()) problems.push(`${field} is empty`)
  }
  for (const field of ['previewUrl', 'artworkUrl', 'storeUrl'] as const) {
    if (!album.itunes[field].startsWith('https://')) problems.push(`itunes.${field} must be an https URL`)
  }
  for (const [source, date] of Object.entries(album.dateSources)) {
    if (!SOURCE_DATE.test(date)) problems.push(`dateSources.${source} "${date}" is not YYYY, YYYY-MM or YYYY-MM-DD`)
  }
  problems.push(...checkReleasedAgainstSources(album))
  return problems
}

/**
 * Is the curated `released` month backed by the independent sources in `dateSources`?
 * Returns one message per problem; an empty array means the month is acceptable.
 *
 * Sources may be partial ("1959", "1959-10"), so each is compared as a period: two periods
 * agree when one contains the other ("1959" contains "1959-10"). ISO strings make that a
 * prefix test, and they sort chronologically, with a year before the months inside it.
 */
export function checkReleasedAgainstSources(album: Album): string[] {
  // A period is a source date cut to month precision: "1959-10-01" -> "1959-10", "1959" stays.
  const periods = Object.values(album.dateSources).map((date) => date.slice(0, 7))
  if (periods.length === 0) return ['no date sources recorded']
  const contains = (outer: string, inner: string) => inner.startsWith(outer)
  const problems: string[] = []
  // Rule 1a: the month must come from a source; a year alone can't supply one.
  const months = periods.filter((p) => p.length === 7)
  if (!months.includes(album.released)) {
    problems.push(
      months.length
        ? `released "${album.released}" is not a month any source reports (${months.join(', ')})`
        : 'no source reports a month, only a year',
    )
  }
  // Rule 1b: no source may point earlier. A period containing `released` (its own year) is fine.
  const earlier = periods.filter((p) => p < album.released && !contains(p, album.released))
  if (earlier.length) {
    problems.push(`released "${album.released}" is not the earliest: a source reports ${earlier.join(', ')}`)
  }
  // Rule 2: when sources disagree, a note must explain the choice. `?? ''` treats a missing
  // note like an empty one; trim() makes a whitespace-only note count as blank.
  const sourcesDisagree = periods.some((a) => periods.some((b) => !contains(a, b) && !contains(b, a)))
  if (sourcesDisagree && !(album.note ?? '').trim()) {
    problems.push('sources disagree on the month but no note explains why')
  }
  return problems
}
