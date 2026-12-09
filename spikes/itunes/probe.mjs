// Spike: can the iTunes Search API supply artwork + 30s previews for curated albums,
// and can we get a trustworthy ORIGINAL release date (year AND month)?
// Run: npm run spike:itunes   (writes spikes/itunes/results.json)
//
// For each seed album it:
//   1. finds the artist's iTunes artistId, then lists ALL of that artist's albums
//      (lookup by artistId is far more reliable than keyword search, which ranks
//      tribute albums above originals);
//   2. keeps every edition whose title starts with the album title, with the API's date,
//      so reissues/remasters are visible, and picks the exact-title edition (else earliest);
//   3. looks up that edition's tracks and finds the chosen song's preview URL;
//   4. reads only the first 64 KB of the preview (HTTP range request) to confirm
//      206 support, codec, and duration. Apple's terms say previews are streamed only,
//      never saved, so nothing is written to disk except the JSON report;
//   5. cross-checks the date against MusicBrainz's release-group "first-release-date"
//      (earliest release anywhere in the world) and compares all sources at MONTH level.
// Dates come only from album (collection) records: a song's releaseDate is the TRACK's
// date (often the single's), which is not the album's date.
// Also does one Deezer check for comparison (CORS header and preview-URL expiry).

import { writeFile } from 'node:fs/promises'

// expectedDate = our starting value (earliest worldwide release); the script checks it.
const SEED = [
  { artist: 'The Beatles', album: "Sgt. Pepper's Lonely Hearts Club Band", song: 'With a Little Help from My Friends', expectedDate: '1967-05-26' },
  { artist: 'Pink Floyd', album: 'The Dark Side of the Moon', song: 'Money', expectedDate: '1973-03-01' },
  { artist: 'Fleetwood Mac', album: 'Rumours', song: 'Dreams', expectedDate: '1977-02-04' },
  { artist: 'Michael Jackson', album: 'Thriller', song: 'Billie Jean', expectedDate: '1982-11-29' },
  { artist: 'Nirvana', album: 'Nevermind', song: 'Smells Like Teen Spirit', expectedDate: '1991-09-24' },
  { artist: 'Radiohead', album: 'OK Computer', song: 'Karma Police', expectedDate: '1997-05-21' },
  { artist: 'Amy Winehouse', album: 'Back to Black', song: 'Rehab', expectedDate: '2006-10-27' },
  { artist: 'Adele', album: '21', song: 'Rolling in the Deep', expectedDate: '2011-01-24' },
  { artist: 'Taylor Swift', album: '1989', song: 'Shake It Off', expectedDate: '2014-10-27' },
  { artist: 'Billie Eilish', album: 'When We All Fall Asleep, Where Do We Go?', song: 'bad guy', expectedDate: '2019-03-29' },
]

const ITUNES_GAP_MS = 3500 // Apple documents ~20 calls/minute; stay under it.
const MB_GAP_MS = 1100 // MusicBrainz allows 1 request/second.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
// Parse as UTC so a timestamp like 1973-03-01T08:00:00Z never shifts a day in a local time zone.
const isoDate = (s) => new Date(s).toISOString().slice(0, 10)
const month = (d) => d?.slice(0, 7) ?? null

function throttled(gapMs) {
  let last = 0
  return async () => {
    const wait = last + gapMs - Date.now()
    if (wait > 0) await sleep(wait)
    last = Date.now()
  }
}
const itunesTurn = throttled(ITUNES_GAP_MS)
const mbTurn = throttled(MB_GAP_MS)

async function itunes(path) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await itunesTurn()
    const res = await fetch(`https://itunes.apple.com/${path}`, { headers: { Origin: 'http://localhost:5173' } })
    if (res.status === 429) {
      console.warn(`  429 rate limited, backing off (attempt ${attempt})`)
      await sleep(10_000 * attempt)
      continue
    }
    if (!res.ok) throw new Error(`iTunes ${res.status} for ${path}`)
    return { cors: res.headers.get('access-control-allow-origin'), json: await res.json() }
  }
  throw new Error(`iTunes kept rate limiting ${path}`)
}

// Parse the MP4 'moov' box from the first bytes of a file: duration and audio codec.
function parseMp4Head(buf) {
  const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl'])
  const out = { durationSec: null, codec: null, encrypted: false, moovFirst: false }
  const walk = (start, end, depth) => {
    let p = start
    while (p + 8 <= end) {
      let size = buf.readUInt32BE(p)
      const type = buf.toString('latin1', p + 4, p + 8)
      if (size < 8 || p + size > buf.length) size = Math.min(end, buf.length) - p
      if (depth === 0 && type === 'moov') out.moovFirst = true
      if (type === 'mvhd') {
        const v = buf[p + 8]
        const ts = v ? buf.readUInt32BE(p + 28) : buf.readUInt32BE(p + 20)
        const du = v ? Number(buf.readBigUInt64BE(p + 32)) : buf.readUInt32BE(p + 24)
        out.durationSec = Math.round((du / ts) * 100) / 100
      }
      if (type === 'stsd') out.codec = buf.toString('latin1', p + 20, p + 24)
      if (['sinf', 'enca', 'drms'].includes(type)) out.encrypted = true
      if (containers.has(type)) walk(p + 8, p + size, depth + 1)
      if (depth === 0 && type === 'mdat') break
      p += size
    }
  }
  walk(0, buf.length, 0)
  return out
}

async function probePreview(url) {
  const res = await fetch(url, { headers: { Range: 'bytes=0-65535' } })
  const buf = Buffer.from(await res.arrayBuffer())
  return {
    status: res.status,
    contentType: res.headers.get('content-type'),
    acceptRanges: res.headers.get('accept-ranges'),
    cors: res.headers.get('access-control-allow-origin'),
    totalBytes: Number((res.headers.get('content-range') || '').split('/')[1]) || null,
    ...parseMp4Head(buf),
  }
}

async function itunesAlbum(seed) {
  const { cors, json: artists } = await itunes(
    `search?term=${encodeURIComponent(seed.artist)}&entity=musicArtist&limit=5&country=US`,
  )
  const artist = artists.results.find((a) => norm(a.artistName) === norm(seed.artist)) ?? artists.results[0]
  if (!artist) return { searchCors: cors, editions: [], chosen: null }

  const { json: albums } = await itunes(`lookup?id=${artist.artistId}&entity=album&limit=200&country=US`)
  const editions = albums.results
    .filter((r) => r.wrapperType === 'collection' && norm(r.collectionName).startsWith(norm(seed.album)))
    .map((r) => ({ collectionId: r.collectionId, collectionName: r.collectionName, apiDate: isoDate(r.releaseDate) }))
  const exact = editions.find((e) => norm(e.collectionName) === norm(seed.album))
  const chosen = exact ?? [...editions].sort((a, b) => a.apiDate.localeCompare(b.apiDate))[0] ?? null
  const out = { searchCors: cors, artistId: artist.artistId, editions, chosen, exactTitleMatch: Boolean(exact), track: null, preview: null }
  if (!chosen) return out

  const { json: tracks } = await itunes(`lookup?id=${chosen.collectionId}&entity=song&country=US`)
  const t = tracks.results.find((r) => r.wrapperType === 'track' && norm(r.trackName).startsWith(norm(seed.song)))
  if (!t) return out
  out.track = {
    trackId: t.trackId,
    trackName: t.trackName,
    trackApiDate: isoDate(t.releaseDate),
    previewUrl: t.previewUrl,
    artworkUrl: t.artworkUrl100?.replace('100x100bb', '600x600bb'),
    storeUrl: t.trackViewUrl,
  }
  if (t.previewUrl) out.preview = await probePreview(t.previewUrl)
  return out
}

async function musicBrainz(seed) {
  const title = seed.album.replace(/[?"]/g, '')
  const query = `releasegroup:"${title}" AND artist:"${seed.artist}" AND primarytype:album`
  let res
  for (let attempt = 1; attempt <= 4; attempt++) {
    await mbTurn()
    res = await fetch(
      `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(query)}&fmt=json&limit=10`,
      { headers: { 'User-Agent': 'curation-spike/0.1', Accept: 'application/json' } },
    )
    if (res.status !== 503) break // MusicBrainz answers 503 when rate limited
    await sleep(2000 * attempt)
  }
  if (!res.ok) return { error: `MusicBrainz ${res.status}` }
  const groups = (await res.json())['release-groups'] ?? []
  // Studio album = primary type Album with no secondary types (excludes Live, Compilation, Remix...).
  const g = groups.find((x) => norm(x.title) === norm(seed.album) && !(x['secondary-types'] ?? []).length)
  return g ? { releaseGroupId: g.id, title: g.title, firstReleaseDate: g['first-release-date'] } : { error: 'no exact match' }
}

async function probeDeezer() {
  const q = encodeURIComponent('artist:"radiohead" track:"karma police"')
  const res = await fetch(`https://api.deezer.com/search?q=${q}&limit=1`, { headers: { Origin: 'http://localhost:5173' } })
  const json = await res.json()
  const preview = json.data?.[0]?.preview ?? ''
  const exp = Number(preview.match(/exp=(\d+)/)?.[1])
  return {
    apiCorsHeader: res.headers.get('access-control-allow-origin'),
    previewHasExpiryToken: Boolean(exp),
    previewValidForMinutes: exp ? Math.round((exp * 1000 - Date.now()) / 60000) : null,
  }
}

const results = []
for (const seed of SEED) {
  process.stdout.write(`${seed.artist} - ${seed.album}\n`)
  try {
    const [it, mb] = await Promise.all([itunesAlbum(seed), musicBrainz(seed)])
    const months = { expected: month(seed.expectedDate), itunes: month(it.chosen?.apiDate), musicBrainz: month(mb.firstReleaseDate) }
    const r = {
      ...seed,
      itunes: it,
      musicBrainz: mb,
      months,
      monthsAgree: months.expected === months.itunes && months.itunes === months.musicBrainz,
      editionsWithDifferentMonth: it.editions.filter((e) => month(e.apiDate) !== months.expected).length,
    }
    results.push(r)
    const p = it.preview
    console.log(
      `  iTunes: ${it.editions.length} editions (${r.editionsWithDifferentMonth} with a different month); ` +
        (it.chosen ? `chose "${it.chosen.collectionName}" ${it.chosen.apiDate}` : 'NO MATCH') +
        (p ? `; preview ${p.status} ${p.codec} ${p.durationSec}s` : '; NO PREVIEW'),
    )
    console.log(
      `  Dates: expected ${seed.expectedDate} | iTunes ${it.chosen?.apiDate ?? '-'} | MusicBrainz ${mb.firstReleaseDate ?? mb.error}` +
        `  => ${r.monthsAgree ? 'MONTH AGREES' : 'MONTH MISMATCH, review'}`,
    )
  } catch (err) {
    console.log(`  ERROR ${err.message}`)
    results.push({ ...seed, error: err.message })
  }
}

const deezer = await probeDeezer()
console.log('Deezer:', deezer)

const report = { ranAt: new Date().toISOString(), node: process.version, deezer, results }
await writeFile(new URL('./results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
console.log('Wrote spikes/itunes/results.json')
