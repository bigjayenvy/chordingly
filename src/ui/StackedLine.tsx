import { Fragment, memo } from 'react'
import type { Line } from '../songs/types'
import { splitWords } from '../songs/words'

/**
 * A lyric with each chord above the letters it belongs to. Wraps by word.
 * Chords are buttons marked with data-chord, which useChordPopup listens for.
 */
export const StackedLine = memo(function StackedLine({ line, index }: { line: Line; index: number }) {
  let count = 0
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
                  <button type="button" data-chord={`${index}-${count++}`} data-line={index}>
                    {chord}
                  </button>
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
