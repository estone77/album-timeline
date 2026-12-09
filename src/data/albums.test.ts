import { describe, expect, it } from 'vitest'
import { albums } from './albums'
import { validateAlbum } from './validate'

describe('albums.json', () => {
  it('has at least 10 albums (enough to fill a timeline)', () => {
    expect(albums.length).toBeGreaterThanOrEqual(10)
  })

  it('has unique ids and unique iTunes tracks', () => {
    expect(new Set(albums.map((a) => a.id)).size).toBe(albums.length)
    expect(new Set(albums.map((a) => a.itunes.trackId)).size).toBe(albums.length)
  })

  it.each(albums.map((a) => [a.id, a] as const))('%s passes data-quality checks', (_id, album) => {
    expect(validateAlbum(album)).toEqual([])
  })
})

describe('checkReleasedAgainstSources', () => {
  it.todo('accepts a month that matches the sources')
  it.todo('flags a month that no source supports')
  it.todo('requires a note when the sources disagree with each other')
})
