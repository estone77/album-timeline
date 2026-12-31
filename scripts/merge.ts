// Merge curation/accepted.json into src/data/albums.json.
// Hand-curated entries already in albums.json win on an ID clash. Every merged album must
// pass validateAlbum; the script refuses to write if any fails. Output is sorted by ID so
// re-runs produce clean diffs.
import { readFile, writeFile } from 'node:fs/promises'
import type { Album } from '../src/data/albums.ts'
import { validateAlbum } from '../src/data/validate.ts'

const ALBUMS = new URL('../src/data/albums.json', import.meta.url)
const ACCEPTED = new URL('../curation/accepted.json', import.meta.url)

const readJson = async (url: URL): Promise<Album[]> => JSON.parse(await readFile(url, 'utf8'))

const existing = await readJson(ALBUMS)
const accepted = await readJson(ACCEPTED)

const byId = new Map(existing.map((a) => [a.id, a]))
let added = 0
for (const album of accepted) {
  if (byId.has(album.id)) continue
  byId.set(album.id, album)
  added++
}

const merged = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))
const failures = merged.flatMap((a) => validateAlbum(a).map((p) => `${a.id}: ${p}`))
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

await writeFile(ALBUMS, JSON.stringify(merged, null, 2) + '\n')
console.log(`albums.json: ${existing.length} existing + ${added} added = ${merged.length}`)
