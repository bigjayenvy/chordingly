import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { kindOf } from '../songs/parts'
import type { Timeline } from '../player/timeline'
import { StackedLine } from './StackedLine'

type Props = {
  timeline: Timeline
  current: number
  running: boolean
  /** The time left on the current line, at the bottom of its box. */
  timer?: ReactNode
  onLine: (index: number, event: MouseEvent) => void
}

/** The whole song, scrolled so the current line stays in the upper half. */
export function SheetView({ timeline, current, running, timer, onLine }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const currentLine = useRef<HTMLDivElement>(null)

  // Also runs on play, in case the player scrolled away while paused.
  useEffect(() => {
    const el = sheet.current!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({
      top: currentLine.current!.offsetTop - el.clientHeight / 5,
      behavior: calm ? 'instant' : 'smooth',
    })
  }, [current, running])

  return (
    <div className="sheet-view sheet" ref={sheet}>
      {timeline.sections.map((section, s) => (
        <section key={s} data-part={kindOf(section.name)}>
          <h2 className="heading">{section.name}</h2>
          {timeline.lines.map(
            ({ line, section: of }, i) =>
              of === s && (
                <div
                  key={i}
                  ref={i === current ? currentLine : undefined}
                  className={i === current ? 'sheet-line line-box' : 'sheet-line'}
                  data-current={i === current || undefined}
                  aria-current={i === current || undefined}
                  data-testid={i === current ? 'line-now' : undefined}
                  onClick={(event) => onLine(i, event)}
                >
                  <StackedLine line={line} index={i} />
                  {i === current && timer}
                </div>
              ),
          )}
        </section>
      ))}
    </div>
  )
}
