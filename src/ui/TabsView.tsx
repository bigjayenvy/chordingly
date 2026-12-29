import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { Timeline } from '../player/timeline'
import type { Transport } from '../player/transport'
import { layOut } from './tabStrip'

type Props = { timeline: Timeline; transport: Transport; current: number; count: number; controlsHeight: number }

/** Room for one beat. Four quick notes in a beat still stay apart. */
const BEAT = 96
/** Room for a letter of the words, and for the space after them. */
const LETTER = 13
const SPACE = 8
/** How long a note stays lit when nothing follows it soon. */
const RINGS = 1

/** The notes slide past a line that stays in place, with the words below. */
export function TabsView({ timeline, transport, current, count, controlsHeight }: Props) {
  const view = useRef<HTMLDivElement>(null)
  const strips = useMemo(
    () => timeline.lines.map((line) => layOut(line, timeline.beatsPerBar, (text) => (text.length * LETTER + SPACE) / BEAT)),
    [timeline],
  )
  const strings = strips.find((strip) => strip.strings.length)?.strings ?? []
  // What is on the screen now, and what comes next. The rest can wait.
  const near = strips.slice(Math.max(0, current - 1), current + 4)

  useEffect(() => {
    const el = view.current!
    const strip = el.querySelector<HTMLElement>('.tab-strip')!
    const head = el.querySelector<HTMLElement>('.tab-head')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const draw = () => {
      const now = transport.position()
      // With less motion, whole bars stand still and the line moves instead.
      const bar = Math.floor(now / timeline.beatsPerBar) * timeline.beatsPerBar
      const at = calm.matches ? bar : now
      strip.style.transform = `translateX(${-at * BEAT}px)`
      head.style.transform = `translateX(${(now - at) * BEAT}px)`
      for (const kind of ['note', 'word', 'name']) {
        const items = [...strip.querySelectorAll<HTMLElement>(`.tab-${kind}`)]
        let last = -Infinity
        // A little early, as a note should be lit when it is struck and not after.
        for (const item of items) if (Number(item.dataset.beat) <= now + 0.05) last = Math.max(last, Number(item.dataset.beat))
        for (const item of items) {
          const lit = Number(item.dataset.beat) === last && (kind !== 'note' || now - last < RINGS)
          if (item.classList.contains('on') !== lit) item.classList.toggle('on', lit)
        }
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [timeline, transport])

  const left = (beat: number): CSSProperties => ({ left: beat * BEAT })
  return (
    <div className="tabs-view" ref={view} style={{ '--strings': strings.length || 6, paddingBottom: controlsHeight } as CSSProperties}>
      <div className={controlsHeight ? 'tab-room still' : 'tab-room'}>
        <p className="tab-count display" aria-hidden="true" data-testid={count ? 'countdown' : undefined}>
          {count || ''}
        </p>
        <div className="tab-window" data-testid="tab" role="img" aria-label="Guitar tab">
          <div className="tab-strings" aria-hidden="true">
            {(strings.length ? strings : Array<string>(6).fill('')).map((name, i) => (
              <span key={i} className="tab-string" style={{ '--string': i } as CSSProperties}>
                <span className="label">{name}</span>
              </span>
            ))}
          </div>
          <div className="tab-from">
            <div className="tab-head" aria-hidden="true" />
            <div className="tab-strip">
              {near.map((strip) => (
                <div key={strip.bars[0]}>
                  {strip.bars.map((beat) => (
                    <span key={beat} className="tab-bar" style={left(beat)} />
                  ))}
                  {strip.chords.map(({ text, beat }, i) => (
                    <span key={i} className="tab-name lyric-next" data-beat={beat} style={left(beat)}>
                      {text}
                    </span>
                  ))}
                  {strip.notes.map(({ beat, string, fret, mark }, i) => (
                    <span key={i} className="tab-note" data-beat={beat} style={{ ...left(beat), '--string': string } as CSSProperties}>
                      <b className="body">{fret}</b>
                      {mark && <i className="small">{mark}</i>}
                    </span>
                  ))}
                  {strip.words.map(({ text, beat, left: at }, i) => (
                    <span key={i} className="tab-word lyric-next" data-beat={beat} style={left(at)}>
                      {text}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="tab-turn small muted">Turn your phone sideways to see more of what's coming.</p>
      </div>
    </div>
  )
}
