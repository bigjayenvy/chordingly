import type { Song } from '../songs/types'
import { StackedLine } from './StackedLine'

/** The whole song to read, with its chords above the words. */
export function SongWords({ song, heading: Heading }: { song: Song; heading: 'h2' | 'h3' }) {
  return song.sections.map((section, s) => (
    <div key={s}>
      <Heading className="label">{section.name}</Heading>
      {section.lines.map((line, i) => (
        <div key={i}>
          <StackedLine line={line} index={i} still />
          {line.tab && <pre className="check-tab small">{line.tab.stave}</pre>}
        </div>
      ))}
    </div>
  ))
}
