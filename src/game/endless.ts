/**
 * Endless mode: pure game rules as a reducer, (state, action) => state.
 * No React, DOM, randomness or storage here (phase 2 may run this on a server):
 * the caller shuffles the deck and saves the high score.
 */

/** The only thing the rules need to know about a card: its release month, "YYYY-MM". */
export interface Card {
  id: string
  released: string
}

export const MAX_STRIKES = 3

export type Phase = 'placing' | 'revealed' | 'over'

export interface GameState<C extends Card> {
  phase: Phase
  /** Cards placed correctly, in release order. Starts with one free card. */
  timeline: C[]
  /** The card being placed (or just placed, while `phase` is 'revealed'). */
  current: C | null
  /** Cards not yet drawn, in draw order. */
  deck: C[]
  score: number
  strikes: number
  /** The result of the last placement, for the reveal. `slot` is the index the player chose. */
  last: { slot: number; correct: boolean } | null
}

export type Action<C extends Card> =
  | { type: 'start'; deck: C[] }
  | { type: 'place'; slot: number }
  | { type: 'next' }

/** An empty game, before 'start'. */
export function initialState<C extends Card>(): GameState<C> {
  return { phase: 'over', timeline: [], current: null, deck: [], score: 0, strikes: 0, last: null }
}

/**
 * Is `slot` a correct position for `card` in `timeline`? Slot i means "before timeline[i]"
 * (slot timeline.length = at the end). Same-month releases can go in either order, so the
 * comparisons are inclusive. "YYYY-MM" strings sort chronologically as plain text.
 */
export function isCorrectSlot(timeline: Card[], card: Card, slot: number): boolean {
  const before = timeline[slot - 1]
  const after = timeline[slot]
  return (!before || before.released <= card.released) && (!after || card.released <= after.released)
}

/** Where `card` belongs: the first correct slot. Used to show the answer after a miss. */
export function correctSlot(timeline: Card[], card: Card): number {
  const slot = timeline.findIndex((c) => card.released < c.released)
  return slot === -1 ? timeline.length : slot
}

export function reducer<C extends Card>(state: GameState<C>, action: Action<C>): GameState<C> {
  switch (action.type) {
    case 'start': {
      const [first, second, ...rest] = action.deck
      if (!first || !second) throw new Error('start needs at least two cards')
      return { phase: 'placing', timeline: [first], current: second, deck: rest, score: 0, strikes: 0, last: null }
    }
    case 'place': {
      const { current, timeline } = state
      if (state.phase !== 'placing' || !current) return state
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot > timeline.length) return state
      const correct = isCorrectSlot(timeline, current, action.slot)
      return {
        ...state,
        phase: 'revealed',
        timeline: correct ? timeline.toSpliced(action.slot, 0, current) : timeline,
        score: state.score + (correct ? 1 : 0),
        strikes: state.strikes + (correct ? 0 : 1),
        last: { slot: action.slot, correct },
      }
    }
    case 'next': {
      if (state.phase !== 'revealed') return state
      const [current, ...deck] = state.deck
      if (state.strikes >= MAX_STRIKES || !current) return { ...state, phase: 'over', current: null }
      return { ...state, phase: 'placing', current, deck, last: null }
    }
  }
}
