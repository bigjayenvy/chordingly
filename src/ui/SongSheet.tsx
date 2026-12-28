import { chordRow } from '../songs/chordRow'
import type { Song } from '../songs/types'

// Temporary: shows how each song was read, for checking chords on a phone.
// Sheet View replaces it in step 4.
export function SongSheet({ song, open }: { song: Song; open?: boolean }) {
  return (
    <details className="card" open={open}>
      <summary className="label">{song.title}</summary>
      <p className="small muted">
        Key of {song.key}, {song.bpm} BPM, {song.beatsPerBar} beats per bar
      </p>
      {song.sections.map((section, i) => (
        <section key={i}>
          <h3 className="label">{section.name}</h3>
          <pre className="sheet">
            {section.lines.map((line, j) => (
              <span key={j}>
                <span className="chord">{chordRow(line)}</span>
                {`\n${line.lyric}\n`}
              </span>
            ))}
          </pre>
        </section>
      ))}
    </details>
  )
}
