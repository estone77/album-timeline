import { describe, expect, it } from 'vitest'
import { albums, type Album } from './albums'
import { checkReleasedAgainstSources, validateAlbum } from './validate'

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

describe('checkReleasedAgainstSources (strict: earliest source month)', () => {
  // A minimal album built from the first real entry, with dates overridden per test.
  const make = (released: string, itunes: string, musicBrainz: string, note?: string): Album => ({
    ...albums[0],
    released,
    dateSources: { itunes, musicBrainz },
    note,
  })

  it('accepts a month that matches the sources', () => {
    expect(checkReleasedAgainstSources(make('1991-09', '1991-09-24', '1991-09-24'))).toEqual([])
  })

  it('flags a month that no source supports', () => {
    expect(checkReleasedAgainstSources(make('1991-08', '1991-09-24', '1991-09-24'))).toHaveLength(1)
  })

  it('flags a month that matches a source but not the earliest one', () => {
    const problems = checkReleasedAgainstSources(make('1967-06', '1967-06-01', '1967-05-26', 'explained'))
    expect(problems).toHaveLength(1)
  })

  it('accepts the earliest month when the disagreement is explained in a note', () => {
    expect(checkReleasedAgainstSources(make('1967-05', '1967-06-01', '1967-05-26', 'UK first'))).toEqual([])
  })

  it('requires a note when the sources disagree with each other', () => {
    expect(checkReleasedAgainstSources(make('1967-05', '1967-06-01', '1967-05-26'))).toHaveLength(1)
    expect(checkReleasedAgainstSources(make('1967-05', '1967-06-01', '1967-05-26', '  '))).toHaveLength(1)
  })

  describe('partial source dates', () => {
    it('accepts a month when the other source gives only the same year', () => {
      expect(checkReleasedAgainstSources(make('1959-10', '1959-10-01', '1959'))).toEqual([])
    })

    it('accepts a month when the other source gives the same month without a day', () => {
      expect(checkReleasedAgainstSources(make('1975-05', '1975-05-01', '1975-05'))).toEqual([])
    })

    it('flags a year-only source that points to an earlier year', () => {
      const problems = checkReleasedAgainstSources(make('1960-02', '1960-02-01', '1959', 'explained'))
      expect(problems).toEqual(['released "1960-02" is not the earliest: a source reports 1959'])
    })

    it('flags an album when no source gives a month', () => {
      expect(checkReleasedAgainstSources(make('1959-01', '1959', '1959'))).toEqual([
        'no source reports a month, only a year',
      ])
    })

    it('rejects malformed partial dates', () => {
      expect(validateAlbum(make('1959-10', '1959-10-01', '1959-13'))).toContain(
        'dateSources.musicBrainz "1959-13" is not YYYY, YYYY-MM or YYYY-MM-DD',
      )
    })
  })
})
