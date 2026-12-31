import { describe, expect, it } from 'vitest'
import { correctSlot, initialState, isCorrectSlot, reducer, type Card, type GameState } from './endless.ts'

const card = (id: string, released: string): Card => ({ id, released })
const a = card('a', '1970-01')
const b = card('b', '1980-06')
const c = card('c', '1990-03')
const d = card('d', '2000-12')

const start = (deck: Card[]) => reducer(initialState<Card>(), { type: 'start', deck })

describe('isCorrectSlot', () => {
  const timeline = [a, c]
  it('accepts the slot between its neighbours', () => {
    expect(isCorrectSlot(timeline, b, 1)).toBe(true)
  })
  it('rejects slots on the wrong side', () => {
    expect(isCorrectSlot(timeline, b, 0)).toBe(false)
    expect(isCorrectSlot(timeline, b, 2)).toBe(false)
  })
  it('accepts either side of a same-month card', () => {
    const twin = card('twin', '1990-03')
    expect(isCorrectSlot(timeline, twin, 1)).toBe(true)
    expect(isCorrectSlot(timeline, twin, 2)).toBe(true)
  })
  it('handles the ends of the timeline', () => {
    expect(isCorrectSlot(timeline, card('old', '1960-01'), 0)).toBe(true)
    expect(isCorrectSlot(timeline, d, 2)).toBe(true)
  })
})

describe('correctSlot', () => {
  it('finds where a card belongs', () => {
    expect(correctSlot([a, c], b)).toBe(1)
    expect(correctSlot([a, c], d)).toBe(2)
  })
})

describe('reducer', () => {
  it('starts with one card on the timeline and the next to place', () => {
    const s = start([b, a, c])
    expect(s.phase).toBe('placing')
    expect(s.timeline).toEqual([b])
    expect(s.current).toEqual(a)
    expect(s.deck).toEqual([c])
  })

  it('a correct placement scores and inserts the card in order', () => {
    const s = reducer(start([b, a, c]), { type: 'place', slot: 0 })
    expect(s.last).toEqual({ slot: 0, correct: true })
    expect(s.score).toBe(1)
    expect(s.timeline.map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('a wrong placement is a strike and leaves the timeline alone', () => {
    const s = reducer(start([b, a, c]), { type: 'place', slot: 1 })
    expect(s.last).toEqual({ slot: 1, correct: false })
    expect(s.strikes).toBe(1)
    expect(s.timeline).toEqual([b])
  })

  it('ignores out-of-range slots and placing twice', () => {
    const s0 = start([b, a, c])
    expect(reducer(s0, { type: 'place', slot: 5 })).toBe(s0)
    const s1 = reducer(s0, { type: 'place', slot: 0 })
    expect(reducer(s1, { type: 'place', slot: 0 })).toBe(s1)
  })

  it('next draws the following card', () => {
    let s = reducer(start([b, a, c]), { type: 'place', slot: 0 })
    s = reducer(s, { type: 'next' })
    expect(s.phase).toBe('placing')
    expect(s.current).toEqual(c)
    expect(s.last).toBeNull()
  })

  it('ends after three strikes', () => {
    const many = [d, a, b, c, card('e', '1975-01')]
    let s: GameState<Card> = start(many)
    for (let i = 0; i < 3; i++) {
      s = reducer(s, { type: 'place', slot: 1 }) // after d (2000): always wrong for these
      s = reducer(s, { type: 'next' })
    }
    expect(s.strikes).toBe(3)
    expect(s.phase).toBe('over')
  })

  it('ends when the deck runs out', () => {
    let s = reducer(start([a, b]), { type: 'place', slot: 1 })
    s = reducer(s, { type: 'next' })
    expect(s.phase).toBe('over')
    expect(s.score).toBe(1)
  })
})
