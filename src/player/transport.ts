import type { Playback } from '../group/protocol'
import { highlightAt, lineAt, type Timeline } from './timeline'

export const BPM_STEP = 2
export const MIN_BPM = 20
export const MAX_BPM = 300
/** The count-in is always 4, 3, 2, 1, a second each, whatever the song. */
export const COUNT_IN = 4

export type Status = 'ready' | 'count-in' | 'playing' | 'paused' | 'ended'

export type Snapshot = {
  status: Status
  /** Index of the highlighted line in the timeline. */
  line: number
  /** Beat of the bar, from 0. */
  beat: number
  /** 4, 3, 2, 1 during the count-in, and 0 otherwise. */
  count: number
  /** The speed here, which a section can change. In whole beats. */
  bpm: number
}

/**
 * Knows where the song is. Position is always worked out from the clock and
 * the moment play began, never by adding up ticks, so it cannot drift. Late or
 * missed frames change when we look, not what we see.
 */
export class Transport {
  #timeline: Timeline
  #now: () => number
  #bpm: number
  #status: 'ready' | 'running' | 'paused' | 'ended' = 'ready'
  /** While running, the song was at #beat when the clock read #time. */
  #beat = 0
  #time = 0
  /** Where the count-in hands over to the song. */
  #entry = 0
  #onChange?: () => void

  /** `now` returns milliseconds from a clock that never goes backwards. */
  constructor(timeline: Timeline, bpm: number, now: () => number = () => performance.now()) {
    this.#timeline = timeline
    this.#bpm = clampBpm(bpm)
    this.#now = now
  }

  /** As exact as it was tapped. The snapshot rounds it. */
  get songBpm() {
    return this.#bpm
  }

  /** Calls back whenever the song is started, stopped, moved or changes speed. */
  onChange(callback: () => void) {
    this.#onChange = callback
    return () => {
      this.#onChange = undefined
    }
  }

  /** Where the song is, for another device to follow. */
  playback(): Playback {
    this.#settle()
    const time = this.#now()
    return { status: this.#status, beat: this.#position(time), entry: this.#entry, time }
  }

  /** Copies another device's place and speed. */
  follow({ status, beat, entry, time }: Playback, bpm: number) {
    this.#bpm = clampBpm(bpm)
    this.#status = status
    this.#beat = beat
    this.#entry = entry
    this.#time = time
  }

  /** Starts or resumes, always after a count-in. */
  play() {
    this.#settle()
    if (this.#status === 'running' || !this.#timeline.lines.length) return
    this.#countInTo(this.#status === 'ended' ? 0 : this.#resumePoint())
  }

  pause() {
    this.#settle()
    if (this.#status !== 'running') return
    // Pausing during the count-in goes back to the place it was leading to.
    this.#beat = Math.max(this.#position(), this.#entry)
    this.#status = 'paused'
    this.#onChange?.()
  }

  /** Pauses at the place the song was at a while ago, when the player stopped. */
  pauseBack(ago: number) {
    this.#settle()
    if (this.#status !== 'running') return
    this.#beat = Math.max(this.#entry, this.#position(this.#now() - ago))
    this.#status = 'paused'
    this.#onChange?.()
  }

  toggle() {
    this.#settle()
    if (this.#status === 'running') this.pause()
    else this.play()
  }

  /** Moves to a line. If the song is playing, it counts in again from there. */
  goToLine(index: number) {
    const line = this.#timeline.lines[index]
    if (!line) return
    this.#settle()
    if (this.#status === 'running') {
      this.#countInTo(line.start)
    } else {
      this.#beat = line.start
      this.#status = 'paused'
      this.#onChange?.()
    }
  }

  goToSection(index: number) {
    const section = this.#timeline.sections[index]
    if (section) this.goToLine(section.firstLine)
  }

  /**
   * Goes on with the same lines, some of them longer or shorter. The song keeps
   * its place in the line. In a line that is now over, it goes on to the next.
   */
  setTimeline(next: Timeline) {
    this.#settle()
    const old = this.#timeline
    const now = this.#now()
    const running = this.#status === 'running'
    const move = (beat: number) => {
      const index = lineAt(old, beat)
      const into = beat - (old.lines[index]?.start ?? 0)
      const { start, beats } = next.lines[index] ?? { start: 0, beats: 0 }
      return start + (into < beats ? into : running ? beats : 0)
    }
    const position = this.#position(now)
    const entry = move(this.#entry)
    // The count-in leads to the same place as before, in the same time.
    this.#beat = running && position < this.#entry ? entry - (this.#entry - position) : move(position)
    this.#entry = entry
    this.#time = now
    this.#timeline = next
    this.#onChange?.()
  }

  snapshot(): Snapshot {
    this.#settle()
    const timeline = this.#timeline
    const position = this.#position()
    const bpm = Math.round(this.#bpm)

    if (this.#status === 'running' && position < this.#entry) {
      return {
        status: 'count-in',
        line: this.#highlight(this.#entry),
        // Ends on the last beat of a bar, so the song starts on the first.
        beat: mod(Math.floor(position - this.#entry), timeline.beatsPerBar),
        count: Math.min(COUNT_IN, Math.ceil(((this.#entry - position) * 60) / this.#bpm - 1e-9)),
        bpm,
      }
    }
    const start = timeline.lines[lineAt(timeline, position)]?.start ?? 0
    return {
      status: this.#status === 'running' ? 'playing' : this.#status,
      line: this.#highlight(position),
      beat: Math.floor(position - start) % timeline.beatsPerBar,
      count: 0,
      bpm,
    }
  }

  /** The beat the song is on now. Before the first beat while it counts in. */
  position(): number {
    this.#settle()
    return this.#status === 'ended' ? this.#timeline.totalBeats : this.#position()
  }

  /** How far the song is through the highlighted line, from 0 to 1. */
  lineProgress(): number {
    this.#settle()
    if (this.#status === 'ended') return 1
    const position = Math.max(this.#position(), this.#status === 'running' ? this.#entry : 0)
    const line = this.#timeline.lines[this.#highlight(position)]
    if (!line) return 0
    // Pickup words are sung early, so the whole line runs early.
    return Math.min(1, Math.max(0, (position + this.#timeline.pickupBeats - line.start) / line.beats))
  }

  #highlight(position: number) {
    return highlightAt(this.#timeline, position)
  }

  #position(now = this.#now()) {
    if (this.#status !== 'running') return this.#beat
    return this.#beat + ((now - this.#time) * this.#bpm) / 60_000
  }

  /** Notices that the song has finished, however late we look. */
  #settle() {
    if (this.#status === 'running' && this.#position() >= this.#timeline.totalBeats) {
      this.#status = 'ended'
      this.#beat = this.#timeline.lines.at(-1)!.start
    }
  }

  #countInTo(entry: number) {
    this.#entry = entry
    // In beats, like everything else here, so whoever follows needs no other sum.
    this.#beat = entry
    this.#status = 'running'
    this.#beat = entry - (COUNT_IN * this.#bpm) / 60
    this.#time = this.#now()
    this.#onChange?.()
  }

  /**
   * A count-in has to lead to the first beat of a bar, so go back to the start
   * of the bar. If pickup words had already lit the next line, start that line.
   */
  #resumePoint() {
    const { lines, beatsPerBar } = this.#timeline
    const lit = lines[this.#highlight(this.#beat)]!
    if (this.#beat < lit.start) return lit.start
    const into = this.#beat - lit.start
    return lit.start + Math.floor(into / beatsPerBar) * beatsPerBar
  }
}

const mod = (n: number, by: number) => ((n % by) + by) % by

function clampBpm(bpm: number) {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, bpm))
}
