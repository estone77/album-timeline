import { Fragment, useEffect, useReducer, useState } from 'react'
import type { Album } from '../data/albums.ts'
import { MAX_STRIKES, correctSlot, initialState, reducer, type GameState } from '../game/endless.ts'
import { usePreview } from './usePreview.ts'

const BEST_KEY = 'album-timeline:best'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "1983-06" -> "Jun 1983" */
const formatMonth = (released: string) => `${MONTHS[Number(released.slice(5, 7)) - 1]} ${released.slice(0, 4)}`

/** FisherÃ¢â‚¬â€œYates shuffle (unbiased). Lives in the UI because the game rules stay deterministic. */
function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const readBest = () => Number(localStorage.getItem(BEST_KEY)) || 0

export function Game({ albums }: { albums: Album[] }) {
  const [state, dispatch] = useReducer(reducer<Album>, undefined, initialState<Album>)
  const [started, setStarted] = useState(false)
  /** The high score when this game started: shown as Best, and the bar for a new record. */
  const [bestBefore, setBestBefore] = useState(readBest)
  const best = Math.max(bestBefore, state.score)
  const preview = usePreview()

  useEffect(() => {
    // Sync to an external system (localStorage): the one legitimate job of this effect.
    if (state.score > readBest()) localStorage.setItem(BEST_KEY, String(state.score))
  }, [state.score])

  const start = () => {
    const deck = shuffle(albums)
    dispatch({ type: 'start', deck })
    setStarted(true)
    setBestBefore(readBest())
    preview.play(deck[1].itunes.previewUrl, true)
  }

  const next = () => {
    const upcoming = state.deck[0]
    dispatch({ type: 'next' })
    if (upcoming && state.strikes < MAX_STRIKES) preview.play(upcoming.itunes.previewUrl, true)
    else preview.stop()
  }

  if (!started) return <StartScreen best={best} onStart={start} />
  if (state.phase === 'over') return <OverScreen state={state} best={best} newBest={state.score > bestBefore} onRestart={start} />

  const { current, timeline, last } = state
  if (!current) return null
  const revealed = state.phase === 'revealed'
  const missedAt = revealed && last && !last.correct ? correctSlot(timeline, current) : -1

  return (
    <div className="game">
      <header className="hud">
        <span>
          Score <b>{state.score}</b>
        </span>
        <span aria-label={`${state.strikes} of ${MAX_STRIKES} strikes`} className="strikes">
          {Array.from({ length: MAX_STRIKES }, (_, i) => (
            <span key={i} className={i < state.strikes ? 'strike on' : 'strike'}>
              Ã¢Å“â€¢
            </span>
          ))}
        </span>
        <span>
          Best <b>{best}</b>
        </span>
      </header>

      <section className={`now ${revealed ? (last?.correct ? 'right' : 'wrong') : ''}`}>
        <img className="art" src={current.itunes.artworkUrl} alt={`${current.title} cover`} width={120} height={120} />
        <div className="now-info">
          <div className="title">{current.title}</div>
          <div className="artist">{current.artist}</div>
          <button className="play" onClick={() => preview.play(current.itunes.previewUrl)}>
            {preview.playing ? 'Ã¢ÂÅ¡Ã¢ÂÅ¡ Pause' : 'Ã¢â€“Â¶ Play'} Ã¢â‚¬Å“{current.song}Ã¢â‚¬Â
          </button>
          <div className="credit">
            <a href={current.itunes.storeUrl} target="_blank" rel="noopener noreferrer">
              Listen on Apple Music
            </a>
            <span>Preview provided courtesy of iTunes</span>
          </div>
        </div>
        {revealed && (
          <div className="verdict">
            <span>
              {last?.correct ? 'Correct!' : 'Not quite.'} Released <b>{formatMonth(current.released)}</b>
            </span>
            <button className="primary" onClick={next}>
              {state.strikes >= MAX_STRIKES ? 'See score' : 'Next album'}
            </button>
          </div>
        )}
      </section>

      <p className="hint">{revealed ? '\u00a0' : 'Tap where it goes. Earliest at the top.'}</p>

      <ol className="timeline">
        {timeline.map((album, i) => (
          <Fragment key={album.id}>
            <Slot index={i} state={state} missedAt={missedAt} onPlace={(slot) => dispatch({ type: 'place', slot })} />
            <li className={`card ${revealed && last?.correct && last.slot === i ? 'placed' : ''}`}>
              <img src={album.itunes.artworkUrl} alt="" width={48} height={48} loading="lazy" />
              <div>
                <div className="date">{formatMonth(album.released)}</div>
                <div className="title">{album.title}</div>
                <div className="artist">{album.artist}</div>
              </div>
            </li>
          </Fragment>
        ))}
        <Slot
          index={timeline.length}
          state={state}
          missedAt={missedAt}
          onPlace={(slot) => dispatch({ type: 'place', slot })}
        />
      </ol>
    </div>
  )
}

function Slot({
  index,
  state,
  missedAt,
  onPlace,
}: {
  index: number
  state: GameState<Album>
  missedAt: number
  onPlace: (slot: number) => void
}) {
  if (state.phase === 'placing') {
    return (
      <li className="slot">
        <button onClick={() => onPlace(index)}>Place here</button>
      </li>
    )
  }
  if (index === missedAt) {
    return (
      <li className="slot missed">
        It belonged here ({formatMonth(state.current!.released)})
      </li>
    )
  }
  return null
}

function StartScreen({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <div className="screen">
      <h1>Album Timeline</h1>
      <p>
        Listen to a song, then place its album on the timeline in order of original release. Three wrong
        placements and the run is over.
      </p>
      {best > 0 && <p className="muted">Your best: {best}</p>}
      <button className="primary big" onClick={onStart}>
        Start
      </button>
      <p className="muted small">Turn the sound up. Previews provided courtesy of iTunes.</p>
    </div>
  )
}

function OverScreen({
  state,
  best,
  newBest,
  onRestart,
}: {
  state: GameState<Album>
  best: number
  newBest: boolean
  onRestart: () => void
}) {
  return (
    <div className="screen">
      <h1>{state.strikes >= MAX_STRIKES ? 'Game over' : 'You placed them all!'}</h1>
      <p className="final">{state.score}</p>
      <p className="muted">{newBest ? 'New high score!' : `Best: ${best}`}</p>
      <button className="primary big" onClick={onRestart}>
        Play again
      </button>
    </div>
  )
}
