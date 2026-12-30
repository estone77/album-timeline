import albumsJson from './albums.json' with { type: 'json' }

/**
 * One curated album. albums.json is the source of truth and is reviewed by hand:
 * never copy release dates from an API without checking them (reissues, remasters,
 * and regional release dates all produce wrong values).
 */
export interface Album {
  /** Stable slug, unique across the file: "artist--album". */
  id: string
  artist: string
  title: string
  /**
   * ORIGINAL release month as ISO 8601 year-month ("1997-05"): the earliest release
   * anywhere in the world. Month precision on purpose: sources often disagree on the day.
   * Strings in this format sort correctly as plain text.
   */
  released: string
  /** The well-known song whose preview is played. */
  song: string
  itunes: {
    collectionId: number
    trackId: number
    /** 30-second AAC preview. Apple's terms: stream only, never download or cache. */
    previewUrl: string
    artworkUrl: string
    /** Link to the song on Apple Music (shown next to the preview, per Apple's terms). */
    storeUrl: string
  }
  /**
   * Dates from each independent source, kept so every `released` value can be audited.
   * ISO 8601 at the precision the source gives: "1959-10-01", or partial "1975-05" / "1959".
   */
  dateSources: {
    itunes: string
    musicBrainz: string
  }
  /** Why `released` was chosen when the sources disagree. */
  note?: string
}

export const albums: Album[] = albumsJson
