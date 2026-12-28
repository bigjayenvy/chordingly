import { Fragment, memo } from 'react'
import type { Line } from '../songs/types'
import { splitWords } from '../songs/words'

type Props = { line: Line; index: number; isClear?: (name: string) => boolean; open?: string }

/**
 * A lyric with each chord above the letters it belongs to. Wraps by word.
 * Chords are buttons marked with data-chord, which useChordPopup listens for.
 * While checking a pasted song, unclear chords are marked with a question mark.
 */
export const StackedLine = memo(function StackedLine({ line, index, isClear, open }: Props) {
  let count = 0
  function chordButton(name: string) {
    const id = `${index}-${count++}`
    const unclear = isClear && !isClear(name)
    const look = [unclear && 'unclear', id === open && 'open'].filter(Boolean).join(' ')
    return (
      <button type="button" data-chord={id} data-line={index} className={look || undefined}>
        {unclear ? `${name}?` : name}
      </button>
    )
  }
  // A word with no chord takes no chord row, so a wrapped row without any
  // chords leaves no blank space above it.
  return splitWords(line).map((word, i) => (
    <Fragment key={i}>
      <span className="word">
        {word.map(({ chord, text }, j) => (
          <span className="segment" key={j}>
            {word.some((s) => s.chord) && (
              <span className={chord ? 'segment-chord named' : 'segment-chord'}>
                {chord ? (
                  chordButton(chord)
                ) : (
                  '\u00a0'
                )}
              </span>
            )}
            <span className="segment-text">{text || '\u00a0'}</span>
          </span>
        ))}
      </span>{' '}
    </Fragment>
  ))
})
