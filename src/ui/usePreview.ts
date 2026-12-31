import { useEffect, useRef, useState } from 'react'

/**
 * One shared HTMLAudioElement for every preview (the iOS pattern confirmed in the spike:
 * the first tap unlocks it, and later play() calls on the same element are allowed).
 * Apple's terms: previews are streamed from their URL, never downloaded or cached.
 */
export function usePreview() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)

  const element = () => {
    if (!audio.current) {
      const el = new Audio()
      el.preload = 'none'
      el.addEventListener('play', () => setPlaying(true))
      el.addEventListener('pause', () => setPlaying(false))
      el.addEventListener('ended', () => setPlaying(false))
      audio.current = el
    }
    return audio.current
  }

  useEffect(() => () => audio.current?.pause(), [])

  /** Call from a tap handler. Starts `url` from the top, or toggles it if already loaded. */
  const play = (url: string, restart = false) => {
    const el = element()
    if (el.src !== url) el.src = url
    else if (!restart && !el.paused) return el.pause()
    if (restart) el.currentTime = 0
    el.play().catch(() => setPlaying(false))
  }

  const stop = () => audio.current?.pause()

  return { play, stop, playing }
}
