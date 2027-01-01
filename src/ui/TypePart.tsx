import { useId, useState } from 'react'
import { movedTo } from '../songs/editRows'
import { keepPlaced, linesOf, renamed, typedPart, withPlaced } from '../songs/parts'
import { isClear, readChords, toSections, type Row } from '../songs/paste'
import type { Typed } from './AddPart'
import { Icon } from './Icon'
import { Paper } from './Paper'
import { StackedLine } from './StackedLine'

type Props = {
  value: Typed
  onChange: (value: Typed) => void
  /** Chords to tap, as some are hard to type on a phone. */
  likely: string[]
  onBack: () => void
  onAdd: (rows: Row[]) => void
}

/** A part from nothing: first its words, then the chords of each line. */
export function TypePart({ value, onChange, likely, onBack, onAdd }: Props) {
  const { name, lyrics, chords, placed = [] } = value
  const [problem, setProblem] = useState('')
  /** Where a chord that is tapped goes. */
  const [line, setLine] = useState(0)
  const id = useId()
  const words = linesOf(lyrics)
  const rows = typedPart(name, lyrics, chords, placed)
  const lines = toSections(rows).flatMap((section) => section.lines)
  const unclear = chords.slice(0, words.length || undefined).flatMap((text) => readChords(text)).filter((chord) => !isClear(chord.name))
  const change = (i: number, text: string) => {
    setProblem('')
    const names = readChords(text).map((chord) => chord.name)
    onChange({
      ...value,
      chords: Array.from({ length: Math.max(chords.length, i + 1) }, (_, n) => (n === i ? text : (chords[n] ?? ''))),
      // With no chords left, the next ones are shared over the words again.
      placed: placed[i] ? withPlaced(placed, i, names.length ? renamed(placed[i], names, words[i] ?? '') : null) : placed,
    })
  }
  const place = (i: number, chord: number, at: number) => {
    const old = lines[i]!.chords
    const next = movedTo(old, chord, at)
    // Past another chord, the field has them in their new order.
    const swapped = next.some(({ name }, n) => name !== old[n]!.name)
    onChange({
      ...value,
      chords: swapped ? chords.map((text, n) => (n === i ? next.map(({ name }) => name).join(' ') : text)) : chords,
      placed: withPlaced(placed, i, next),
    })
  }
  const field = (i: number, label: string) => (
    <input
      className="field body"
      aria-label={label}
      placeholder="Chords, such as G D"
      value={chords[i] ?? ''}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="words"
      spellCheck={false}
      onChange={(event) => change(i, event.target.value)}
    />
  )
  // Without words there is a field for each row of chords, and always an empty one for the next.
  const filled = chords.reduce((last, text, i) => (text.trim() ? i + 1 : last), 0)

  return (
    <form
      className="step"
      noValidate
      aria-label={name}
      onSubmit={(event) => {
        event.preventDefault()
        if (rows.length < 2) return setProblem('Type the words or the chords of this part first.')
        onAdd(rows)
      }}
    >
      <h2 className="heading">{name}</h2>
      <div>
        <label className="label" htmlFor={id}>
          Lyrics
        </label>
        <textarea
          id={id}
          className="field body"
          rows={5}
          placeholder="One line for each line you sing. Leave it empty for a part without words."
          spellCheck={false}
          autoComplete="off"
          value={lyrics}
          onChange={(event) => {
            setProblem('')
            onChange({ ...value, lyrics: event.target.value, placed: keepPlaced(placed, words, linesOf(event.target.value)) })
          }}
        />
      </div>
      <div role="group" aria-label="Chords">
        <p className="label">Chords</p>
        <p className="small muted">
          {words.length ? 'Type the chords of each line, in order. They are shared over its words. Drag a chord to move it.' : 'Type a row of chords for each line you play.'}
        </p>
      </div>
      <ol className="typed-lines sheet">
        {words.length
          ? words.map((text, i) => (
              <li key={i} onFocus={() => setLine(i)}>
                {lines[i]?.chords.length ? (
                  <Paper words={text} chords={lines[i].chords} isClear={isClear} onPlace={(chord, at) => place(i, chord, at)} />
                ) : (
                  <div>{lines[i] && <StackedLine line={lines[i]} index={i} still />}</div>
                )}
                {field(i, `Chords for: ${text}`)}
              </li>
            ))
          : Array.from({ length: filled + 1 }, (_, i) => (
              <li key={i} onFocus={() => setLine(i)}>
                {field(i, `Chords of row ${i + 1}`)}
              </li>
            ))}
      </ol>
      {likely.length > 0 && (
        <div className="likely" role="group" aria-label={`Add to ${words.length ? 'line' : 'row'} ${line + 1}`}>
          {likely.map((chord) => (
            <button key={chord} type="button" className="label" onClick={() => change(line, `${(chords[line] ?? '').trimEnd()} ${chord}`.trimStart())}>
              {chord}
            </button>
          ))}
        </div>
      )}
      <p role="alert" className="body problem">
        {problem || (unclear.length > 0 && `We don't know ${[...new Set(unclear.map((chord) => chord.name))].join(', ')}. Check the spelling, or add it as it is.`)}
      </p>
      <div className="controls-main">
        <button type="button" className="button label" onClick={onBack}>
          Go back
        </button>
        <button className="button main label">
          <Icon name="plus" /> Add {name}
        </button>
      </div>
    </form>
  )
}
