import { Fragment, memo } from 'react'
import type { Line } from '../songs/types'
import { segmentSpans, splitWords } from '../songs/words'

type Props = { line: Line; index: number; isClear?: (name: string) => boolean; open?: string; still?: boolean }

/**
 * A lyric with each chord above the letters it belongs to. Wraps by word.
 * Chords are buttons marked with data-chord, which useChordPopup listens for.
 * A `still` line is only to look at, with no buttons.
 * While checking a pasted song, unclear chords are marked with a question mark.
 */
export const StackedLine = memo(function StackedLine({ line, index, isClear, open, still }: Props) {
  let count = 0
  const words = splitWords(line)
  const spans = segmentSpans(words)
  const sung = line.lyric.trim() !== ''
  function chordButton(name: string) {
    if (still) return name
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
  if (line.tab && !sung && !line.chords.length) return <span className="tab-only">Guitar tab</span>
  return words.map((word, i) => (
    <Fragment key={i}>
      <span className="word">
        {word.map(({ chord, text }, j) => (
          <span className="segment" key={j} data-from={spans[i]![j]!.from} data-to={spans[i]![j]!.to}>
            {word.some((s) => s.chord) && (
              <span className={chord ? 'segment-chord named' : 'segment-chord'} data-fill={chord ?? ''}>
                {chord ? (
                  chordButton(chord)
                ) : (
                  '\u00a0'
                )}
              </span>
            )}
            {sung && (
              <span className="segment-text" data-fill={text}>
                {text || '\u00a0'}
              </span>
            )}
          </span>
        ))}
      </span>{' '}
    </Fragment>
  ))
})
