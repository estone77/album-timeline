import type { Album } from './albums'

const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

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
    if (!ISO_DATE.test(date)) problems.push(`dateSources.${source} "${date}" is not YYYY-MM-DD`)
  }
  problems.push(...checkReleasedAgainstSources(album))
  return problems
}

/**
 * Is the curated `released` month backed by the independent sources in `dateSources`?
 * Returns one message per problem; an empty array means the month is acceptable.
 */
export function checkReleasedAgainstSources(album: Album): string[] {
  const sourceMonths = Object.values(album.dateSources).map((date) => date.slice(0, 7))
  if (sourceMonths.length === 0) return ['no date sources recorded']
  // YYYY-MM strings sort chronologically, so the first after sorting is the earliest.
  const earliest = [...sourceMonths].sort()[0]
  const sourcesDisagree = new Set(sourceMonths).size > 1
  const problems: string[] = []
  // Rule 1: the curated month must be the earliest month any source reports.
  if (album.released !== earliest) {
    problems.push(`released "${album.released}" is not the earliest source month "${earliest}"`)
  }
  // Rule 2: when sources disagree, a note must explain the choice. `?? ''` treats a missing
  // note like an empty one; trim() makes a whitespace-only note count as blank.
  if (sourcesDisagree && !(album.note ?? '').trim()) {
    problems.push('sources disagree on the month but no note explains why')
  }
  return problems
}
