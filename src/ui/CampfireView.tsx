import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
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
  /** Room an open chord pop-up needs at the bottom, or 0. */
  popupHeight: number
  /** How long a line takes to slide in, in seconds. */
  slide: number
  /** Stands above the current line. */
  stepper?: ReactNode
  onLine: (index: number, event: MouseEvent) => void
}

/** Now and next. The current line is as large as fits. */
export function CampfireView({ timeline, current, running, controlsHeight, popupHeight, slide, stepper, onLine }: Props) {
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
    const clear = room - Math.max(controlsHeight, popupHeight)
    const fits = (size: number) => {
      const el = now.current!
      el.style.setProperty('--now-size', `${size}px`)
      // The current line always stays clear of the controls and the pop-up. The next line may
      // sit behind them for the few seconds before they fade.
      // These heights are rounded, so leave a pixel.
      const end = next.current ? next.current.offsetTop + next.current.offsetHeight + 1 : 0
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
  }, [timeline, current, running, controlsHeight, popupHeight, resized, Boolean(stepper)])

  const following = timeline.lines[current + 1]
  return (
    <div className={stepper ? 'campfire with-stepper' : 'campfire'} ref={stage} style={{ '--slide': `${slide}s` } as CSSProperties}>
      <div className="campfire-now lyric-now line-box" ref={now} data-current data-testid="line-now" onClick={(event) => onLine(current, event)}>
        {stepper}
        <div className="slide" key={current}>
          <StackedLine line={timeline.lines[current]!.line} index={current} />
        </div>
      </div>
      {following && (
        <div className="campfire-next lyric-next" ref={next} data-testid="line-next" onClick={(event) => onLine(current + 1, event)}>
          <StackedLine line={following.line} index={current + 1} />
        </div>
      )}
    </div>
  )
}
