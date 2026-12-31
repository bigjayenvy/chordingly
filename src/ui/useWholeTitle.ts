import { useEffect, useLayoutEffect, useRef } from 'react'

/** How much room a title gets, until it fits on two lines. See .song-card in app.css. */
const STEPS = ['', 'wide', 'small', 'full'] as const

/**
 * Keeps the title of a song in a list whole. One that needs more than two lines
 * gets the place of the buttons, then smaller letters, then the width of the card. Give the ref to
 * the card. Its title is the first `.label` in it.
 */
export function useWholeTitle(title: string) {
  const card = useRef<HTMLLIElement>(null)
  const fit = () => {
    const el = card.current
    const words = el?.querySelector('.label')
    if (!el || !words) return
    for (const step of STEPS) {
      el.dataset.title = step
      if (words.scrollHeight <= words.clientHeight + 1) return
    }
  }
  // Before it is seen, so nothing jumps.
  useLayoutEffect(fit, [title])
  useEffect(() => {
    let width = 0
    const sizes = new ResizeObserver(([entry]) => {
      // Its own changes only make the card higher.
      if (entry!.contentRect.width === width) return
      width = entry!.contentRect.width
      fit()
    })
    sizes.observe(card.current!)
    void document.fonts.ready.then(fit)
    return () => sizes.disconnect()
  }, [])
  return card
}
