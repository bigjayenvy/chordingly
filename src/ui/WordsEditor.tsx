import { useRef } from 'react'
import { startOfWord } from '../songs/editRows'
import type { Chord } from '../songs/types'
import { Icon } from './Icon'
import { Paper } from './Paper'

type Props = {
  words: string
  chords: Chord[]
  /** The chord that is open. */
  open?: number
  isClear: (name: string) => boolean
  likely: string[]
  focusWords: boolean
  onWords: (words: string) => void
  /** Opens a chord, or closes the one that is open. */
  onOpen: (chord: number | undefined) => void
  /** Without a name, for the player to choose one. */
  onAdd: (name: string, at?: number) => void
  onName: (name: string) => void
  onPlace: (chord: number, at: number) => void
  onDone: () => void
}

/**
 * One line as it looks on paper: the words, with the chords above them. A
 * chord can be dragged to another letter, and a tap above a word adds one.
 */
export function WordsEditor({ words, chords, open, isClear, likely, focusWords, onWords, onOpen, onAdd, onName, onPlace, onDone }: Props) {
  const cursor = useRef<number>(undefined)
  const chord = open === undefined ? undefined : chords[open]
  return (
    <div className="words-editor">
      <Paper words={words} chords={chords} open={open} isClear={isClear} onOpen={onOpen} onPlace={onPlace} onTap={(at) => onAdd('', at)}>
        <input
          className="paper-words"
          aria-label="Words"
          value={words}
          placeholder="Words"
          autoFocus={focusWords}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          enterKeyHint="done"
          onSelect={(event) => (cursor.current = event.currentTarget.selectionStart ?? undefined)}
          onChange={(event) => onWords(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && onDone()}
        />
      </Paper>
      <div className="chord-choices" role="group" aria-label={chord ? 'Name this chord' : 'Add a chord'}>
        <button
          type="button"
          className="chord-add label"
          onClick={() => {
            onAdd('', cursor.current === undefined ? undefined : startOfWord(words, cursor.current))
            cursor.current = undefined
          }}
        >
          <Icon name="plus" /> Add chord
        </button>
        {likely.map((name) => (
          <button
            key={name}
            type="button"
            className="chord-choice"
            aria-label={chord ? `Change to ${name}` : `Add ${name}`}
            onClick={() => {
              if (chord) return onName(name)
              onAdd(name, cursor.current === undefined ? undefined : startOfWord(words, cursor.current))
              cursor.current = undefined
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="small muted">
        {chord ? 'Drag the chord, or choose another name for it.' : chords.length ? 'Tap above a word to add a chord. Drag a chord to move it.' : 'Tap above a word to add a chord.'}
      </p>
    </div>
  )
}
