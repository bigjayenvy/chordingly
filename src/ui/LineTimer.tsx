import { useLayoutEffect, useRef } from 'react'
import type { Transport } from '../player/transport'

/**
 * The time left on the current line: a full bar that runs empty, and is full
 * again on the next line. It writes to the page directly, as React has no need
 * to know about every frame.
 */
export function LineTimer({ transport, beats }: { transport: Transport; beats: number }) {
  const left = useRef<HTMLSpanElement>(null)
  // As it moves between the line and the header, it has to stop as soon as it goes.
  useLayoutEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = ''
    const draw = () => {
      const progress = transport.lineProgress()
      // With less motion it takes a step on each beat instead.
      const part = 1 - (calm.matches ? Math.floor(progress * beats + 1e-6) / beats : progress)
      const next = `scaleX(${part.toFixed(4)})`
      if (next !== last) left.current!.style.transform = last = next
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [transport, beats])
  return (
    <span className="line-timer" data-testid="line-timer" aria-hidden="true">
      <span ref={left} />
    </span>
  )
}
