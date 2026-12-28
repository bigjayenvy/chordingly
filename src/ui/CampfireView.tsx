import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Timeline } from '../player/timeline'
import { StackedLine } from './StackedLine'

// The type tokens the current line grows between: lyric-next and display.
const SMALLEST = 24
const LARGEST = 72

type Props = {
  timeline: Timeline
  current: number
  running: boolean
  /** Height the controls cover at the bottom when they are showing. */
  controlsHeight: number
  /** How long a line takes to slide in, in seconds. */
  slide: number
  onLine: (index: number) => void
}

/** Now and next. The current line is as large as fits. */
export function CampfireView({ timeline, current, running, controlsHeight, slide, onLine }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const now = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLDivElement>(null)
  const [resized, setResized] = useState(0)

  useEffect(() => {
    const again = () => setResized((n) => n + 1)
    const observer = new ResizeObserver(again)
    observer.observe(stage.current!)
    void document.fonts.ready.then(again)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const room = stage.current!.clientHeight
    const clear = room - controlsHeight
    const fits = (size: number) => {
      const el = now.current!
      el.style.setProperty('--now-size', `${size}px`)
      // The current line always stays clear of the controls. The next line may
      // sit behind them for the few seconds before they fade.
      const end = next.current ? next.current.offsetTop + next.current.offsetHeight : 0
      return (
        el.scrollWidth <= el.clientWidth &&
        el.offsetTop + el.offsetHeight <= clear &&
        end <= (running ? room : clear)
      )
    }
    let low = SMALLEST
    let high = LARGEST
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (fits(middle)) low = middle
      else high = middle - 1
    }
    const allFits = fits(low)
    // Better no next line than one cut in half by the controls.
    if (next.current) next.current.style.visibility = allFits || running ? '' : 'hidden'
  }, [timeline, current, running, controlsHeight, resized])

  const following = timeline.lines[current + 1]
  return (
    <div className="campfire" ref={stage} style={{ '--slide': `${slide}s` } as CSSProperties}>
      <div className="campfire-now lyric-now" ref={now} data-testid="line-now" onClick={() => onLine(current)}>
        <div className="slide" key={current}>
          <StackedLine line={timeline.lines[current]!.line} />
        </div>
      </div>
      {following && (
        <div className="campfire-next lyric-next" ref={next} data-testid="line-next" onClick={() => onLine(current + 1)}>
          <StackedLine line={following.line} />
        </div>
      )}
    </div>
  )
}
