import { describe, expect, it } from 'vitest'
import { albums } from '../src/data/albums.ts'
import { albumId, bestMatch, creditMatches, earliestDate, lucene, namesArtist, norm, spread, stripEdition, titleMatches } from './curate.ts'

describe('albumId', () => {
  it('reproduces every hand-made id in albums.json', () => {
    for (const a of albums) expect(albumId(a.artist, a.title)).toBe(a.id)
  })
})

describe('norm', () => {
  it('treats & as "and" and ignores accents and punctuation', () => {
    expect(norm('Prince & The Revolution')).toBe(norm('Prince and the Revolution'))
    expect(norm('Beyoncé')).toBe('beyonce')
  })
  it('drops accents inside a word without splitting it', () => {
    expect(norm("(Pronounced 'Lĕh-'nérd 'Skin-'nérd)")).toBe(norm('Pronounced Leh-Nerd Skin-Nerd'))
    expect(norm('Céline Dion')).toBe('celine dion')
  })
  it('ignores periods, so abbreviations match', () => {
    expect(norm("Surfin' U.S.A.")).toBe(norm("Surfin' USA"))
  })
})

describe('stripEdition', () => {
  it('removes edition labels', () => {
    expect(stripEdition('Abbey Road (Remastered)')).toBe('Abbey Road')
    expect(stripEdition('Money - 2011 Remaster')).toBe('Money')
    expect(stripEdition('Rumours [Super Deluxe Edition]')).toBe('Rumours')
    expect(stripEdition('No Problem (feat. Lil Wayne & 2 Chainz)')).toBe('No Problem')
  })
  it('keeps labels that mean a different recording', () => {
    expect(stripEdition("1989 (Taylor's Version)")).toBe("1989 (Taylor's Version)")
    expect(stripEdition('Rumours (Live)')).toBe('Rumours (Live)')
  })
})

describe('bestMatch', () => {
  const names = ['1989 (Taylor\'s Version)', '1989 (Deluxe Edition)', '1989']
  it('prefers an exact title over an edition-stripped one', () => {
    expect(bestMatch(names, (n) => n, '1989')).toEqual({ item: '1989', quality: 'exact' })
  })
  it('accepts an edition label as exact, and a prefix only as inexact', () => {
    expect(bestMatch(names.slice(0, 2), (n) => n, '1989')).toEqual({ item: '1989 (Deluxe Edition)', quality: 'exact' })
    expect(bestMatch(names.slice(0, 1), (n) => n, '1989').quality).toBe('inexact')
  })
})

describe('lucene', () => {
  it('keeps a single & (not an operator) but removes query syntax', () => {
    expect(lucene('Mumford & Sons')).toBe('Mumford & Sons')
    expect(lucene('Who? (Live) a && b')).toBe('Who   Live  a   b')
  })
})

describe('earliestDate', () => {
  it('keeps the original year over a later reissue with a full date', () => {
    expect(earliestDate(['1997-03-01', '1959'])).toBe('1959')
  })
  it('upgrades to a full date within the same period', () => {
    expect(earliestDate(['1975-05', '2000-07-04', '1975-05-01'])).toBe('1975-05-01')
  })
})

describe('MusicBrainz matching', () => {
  it('accepts a credit that starts with the seed artist, ignoring "The"', () => {
    expect(creditMatches('The Mahavishnu Orchestra with John McLaughlin', 'Mahavishnu Orchestra')).toBe(true)
    expect(creditMatches('Fugees (Refugee Camp)', 'Fugees')).toBe(true)
  })
  it('rejects a different artist that merely shares a first word', () => {
    expect(creditMatches('Princess Nokia', 'Prince')).toBe(false)
  })
  it('matches either half of a double title', () => {
    expect(titleMatches('Otis Blue / Otis Redding Sings Soul', 'Otis Blue')).toBe(true)
    expect(titleMatches('Otis Blue / Otis Redding Sings Soul', 'Otis')).toBe(false)
  })
})

describe('namesArtist (iTunes cross-artist fallback)', () => {
  it('accepts a fuller name containing every word of the seed artist', () => {
    expect(namesArtist('Daryl Hall & John Oates', 'Hall & Oates')).toBe(true)
  })
  it('rejects an unrelated artist with an album of the same title', () => {
    expect(namesArtist('Tommy Bolin', 'Hall & Oates')).toBe(false)
  })
})

describe('spread', () => {
  it('picks first, last, and evenly spaced entries', () => {
    expect(spread([0, 1, 2, 3, 4, 5, 6, 7, 8], 3)).toEqual([0, 4, 8])
  })
})
