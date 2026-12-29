import { useEffect, useRef, type PointerEvent } from 'react'

/** How close to the edge of the screen a drag starts to scroll the page. */
const EDGE = 80
const SCROLL_STEP = 8

/**
 * Drags rows into a new order. The rows move with transforms while dragging,
 * and `onMove` is called once, when the row is let go.
 */
export function useDragOrder(onMove: (from: number, to: number) => void) {
  const cancel = useRef(() => {})
  useEffect(() => () => cancel.current(), [])

  return function start(event: PointerEvent<HTMLElement>, from: number) {
    if (event.button !== 0) return
    const handle = event.currentTarget
    const row = handle.closest('li')!
    const rows = [...row.parentElement!.children] as HTMLElement[]
    const middles = rows.map((el) => el.offsetTop + el.offsetHeight / 2)
    const gap = rows.length > 1 ? rows[1]!.offsetTop - rows[0]!.offsetTop - rows[0]!.offsetHeight : 0
    const room = row.offsetHeight + gap
    const startY = event.clientY + scrollY
    let y = event.clientY
    let to = from
    let frame = 0
    handle.setPointerCapture(event.pointerId)
    row.classList.add('dragging')

    const draw = () => {
      if (y < EDGE) scrollBy(0, -SCROLL_STEP)
      else if (y > innerHeight - EDGE) scrollBy(0, SCROLL_STEP)
      const moved = y + scrollY - startY
      const middle = middles[from]! + moved
      // Swaps once it is halfway over the next row.
      const below = middles.filter((m, i) => i > from && middle > m - room / 2).length
      const above = middles.filter((m, i) => i < from && middle < m + room / 2).length
      to = from + below - above
      rows.forEach((el, i) => {
        const shift = i === from ? moved : i > from && i <= to ? -room : i < from && i >= to ? room : 0
        el.style.transform = shift ? `translateY(${shift}px)` : ''
      })
      frame = requestAnimationFrame(draw)
    }
    const move = (e: globalThis.PointerEvent) => {
      y = e.clientY
    }
    const finish = () => {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', drop)
      handle.removeEventListener('pointercancel', finish)
      row.classList.remove('dragging')
      for (const el of rows) el.style.transform = ''
      cancel.current = () => {}
    }
    const drop = () => {
      // The last move may not have been drawn yet.
      cancelAnimationFrame(frame)
      draw()
      finish()
      if (to !== from) onMove(from, to)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', drop)
    handle.addEventListener('pointercancel', finish)
    cancel.current = finish
    draw()
  }
}
