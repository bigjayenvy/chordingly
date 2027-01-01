import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { startOfWord } from '../songs/editRows'
import type { Chord } from '../songs/types'

type Props = {
  words: string
  chords: Chord[]
  /** The chord that is open. */
  open?: number
  isClear: (name: string) => boolean
  /** Opens a chord, or closes the one that is open. */
  onOpen?: (chord: number | undefined) => void
  onPlace: (chord: number, at: number) => void
  /** A tap above the words, at the start of a word. */
  onTap?: (at: number) => void
  /** The words, when they can be typed here. */
  children?: ReactNode
}

/** Further than a finger trembles. */
const DRAG_FROM = 6
/** How close to the side a drag starts to move a long line along. */
const EDGE = 32

/**
 * A line as it looks on paper, with chords that can be dragged to another
 * letter. A long one moves sideways, chords and words together.
 */
export function Paper({ words, chords, open, isClear, onOpen, onPlace, onTap, children }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLSpanElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const [dragged, setDragged] = useState<{ chord: number; at: number }>()
  const letter = () => ruler.current!.getBoundingClientRect().width / 10
  /** The place in the line under a point on the screen. */
  const placeAt = (x: number) => Math.max(0, Math.floor((x - track.current!.getBoundingClientRect().left) / letter()))

  const wasDragged = useRef(false)
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])

  function grab(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0) return
    const chip = event.currentTarget
    const from = chords[index]!.at
    const startX = event.clientX
    const startScroll = paper.current!.scrollLeft
    let x = startX
    let at = from
    let dragging = false
    let frame = 0
    chip.setPointerCapture(event.pointerId)
    const place = () => {
      const moved = x - startX + paper.current!.scrollLeft - startScroll
      return Math.min(Math.max(0, from + Math.round(moved / letter())), Math.max(words.length, from))
    }
    const draw = () => {
      const { left, right } = paper.current!.getBoundingClientRect()
      if (x < left + EDGE) paper.current!.scrollLeft -= 4
      else if (x > right - EDGE) paper.current!.scrollLeft += 4
      const next = place()
      if (next !== at || !frame) {
        at = next
        setDragged({ chord: index, at })
      }
      frame = requestAnimationFrame(draw)
    }
    const move = (e: globalThis.PointerEvent) => {
      x = e.clientX
      if (dragging || Math.abs(x - startX) < DRAG_FROM) return
      dragging = true
      draw()
    }
    const finish = () => {
      cancelAnimationFrame(frame)
      chip.removeEventListener('pointermove', move)
      chip.removeEventListener('pointerup', drop)
      chip.removeEventListener('pointercancel', finish)
      setDragged(undefined)
      stop.current = () => {}
    }
    const drop = () => {
      // The last move may not have been drawn yet.
      if (dragging) at = place()
      finish()
      if (!dragging) return
      // The click that follows a drag is not a tap.
      wasDragged.current = true
      setTimeout(() => (wasDragged.current = false), 300)
      if (at !== from) onPlace(index, at)
    }
    chip.addEventListener('pointermove', move)
    chip.addEventListener('pointerup', drop)
    chip.addEventListener('pointercancel', finish)
    stop.current = finish
  }

  function onChipKey(event: KeyboardEvent, index: number) {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (!by) return
    event.preventDefault()
    const to = Math.max(0, chords[index]!.at + by)
    onPlace(index, to)
    // Past another chord they change places, and the keys stay with this one.
    const now = chords.filter(({ at }, i) => i !== index && (at < to || (at === to && i < index))).length
    if (now !== index) track.current!.querySelectorAll('button')[now]?.focus()
  }

  const width = `${Math.max(words.length, ...chords.map((c) => c.at + c.name.length)) + 3}ch`
  return (
    <div className="paper sheet" ref={paper}>
      <div className="paper-line" style={{ minWidth: width }}>
        <span className="ruler" ref={ruler} aria-hidden="true">
          0000000000
        </span>
        {/* For fingers and a mouse. Keyboards have the button below. */}
        <div
          className={onTap ? 'chord-track can-add' : 'chord-track'}
          ref={track}
          data-testid="chord-track"
          onClick={(event) => event.target === event.currentTarget && onTap?.(startOfWord(words, placeAt(event.clientX)))}
        >
          {chords.map(({ name, at }, i) => {
            const now = dragged?.chord === i ? dragged.at : at
            const look = ['chord-chip', name && !isClear(name) && 'unclear', i === open && 'open', dragged?.chord === i && 'held']
            return (
              <button
                key={i}
                type="button"
                className={look.filter(Boolean).join(' ')}
                style={{ left: `${now}ch` }}
                aria-pressed={onOpen && i === open}
                aria-label={`${name || 'New chord'}${words[now]?.trim() ? `, above ${words.slice(startOfWord(words, now)).split(/\s/)[0]}` : ''}`}
                onPointerDown={(event) => grab(event, i)}
                onKeyDown={(event) => onChipKey(event, i)}
                onClick={() => wasDragged.current || onOpen?.(i === open ? undefined : i)}
              >
                {name || '?'}
              </button>
            )
          })}
        </div>
        {children ?? <div className="paper-words">{words}</div>}
      </div>
    </div>
  )
}
