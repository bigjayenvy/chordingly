import { useEffect } from 'react'

let opened = false

/**
 * Names a screen, and moves the focus to its heading when you arrive from
 * another one. Without that, a screen reader says nothing and Tab starts from
 * nowhere. Names stay general: a page title can end up in a synced history,
 * and the songs a user adds are private.
 */
export function useScreen(name?: string) {
  useEffect(() => {
    document.title = name ? `${name} - Chordingly` : 'Chordingly'
    const heading = document.querySelector('h1')
    if (opened && heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    opened = true
  }, [name])
}
