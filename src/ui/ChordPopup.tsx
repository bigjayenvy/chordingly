import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { chordShape } from '../chords/shapes'
import { keepsShapes, type Tuning } from '../songs/tuning'
import { ChordDiagram } from './ChordDiagram'
import { placePopup, POPUP_GAP } from './placePopup'
import type { OpenChord } from './useChordPopup'

type Props = {
  chord: OpenChord
  tuning?: Tuning
  player: RefObject<HTMLElement | null>
  onHeight: (height: number) => void
  onLost: () => void
}

/** How to hold a chord. The song keeps playing underneath. */
export function ChordPopup({ chord, tuning, player, onHeight, onLost }: Props) {
  const popup = useRef<HTMLDivElement>(null)
  const shape = chordShape(chord.name)

  // The room it needs, so Campfire View can keep the current line out of the way.
  useLayoutEffect(() => {
    onHeight(popup.current!.offsetHeight + 2 * POPUP_GAP)
    return () => onHeight(0)
  }, [chord.name, onHeight])

  function place() {
    const root = player.current!
    const el = popup.current!
    const button = root.querySelector(`[data-chord="${chord.id}"]`)
    if (!button) return onLost()
    const screen = root.getBoundingClientRect()
    const { left, top } = placePopup(
      button.getBoundingClientRect(),
      { width: el.offsetWidth, height: el.offsetHeight },
      root.querySelector('[data-current]')?.getBoundingClientRect(),
      {
        left: screen.left + POPUP_GAP,
        right: screen.right - POPUP_GAP,
        top: root.querySelector('header')!.getBoundingClientRect().bottom,
        bottom: screen.bottom - POPUP_GAP,
      },
      root.querySelector('.controls:not([inert])')?.getBoundingClientRect().top ?? screen.bottom,
    )
    el.style.left = `${left}px`
    el.style.top = `${top}px`
  }

  // After every render, because the line under it may have moved.
  useLayoutEffect(place)
  // And while Sheet View scrolls or the screen turns.
  const placeNow = useRef(place)
  useLayoutEffect(() => {
    placeNow.current = place
  })
  useEffect(() => {
    const again = () => placeNow.current()
    document.addEventListener('scroll', again, true)
    window.addEventListener('resize', again)
    return () => {
      document.removeEventListener('scroll', again, true)
      window.removeEventListener('resize', again)
    }
  }, [])

  // Underline the chord it belongs to.
  useLayoutEffect(() => {
    const button = player.current!.querySelector(`[data-chord="${chord.id}"]`)
    button?.classList.add('open')
    return () => button?.classList.remove('open')
  }, [chord.id, player])

  return (
    <div className={`chord-popup ${chord.by}`} ref={popup} role="status" data-testid="chord-popup">
      <p className="heading chord-name">{chord.name}</p>
      {shape ? <ChordDiagram shape={shape} /> : <p className="body">No shape for this chord yet</p>}
      {shape && !keepsShapes(tuning) && <p className="small muted">In standard tuning</p>}
    </div>
  )
}
