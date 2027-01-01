import { useEffect, useId, useState } from 'react'
import { copyOf, isIntro, keepPlaced, kindOf, linesOf, namesToAdd, nextName, withWords, type Placed } from '../songs/parts'
import { likelyChords, movedTo } from '../songs/editRows'
import { isClear, toSections, type Row } from '../songs/paste'
import { TextField } from './AddSong'
import { Icon } from './Icon'
import { Paper } from './Paper'
import { TypePart } from './TypePart'
import { StackedLine } from './StackedLine'

export type Part = { name: string; label: string; rows: Row[] }

const wordsOf = (part: Part) => toSections(part.rows).flatMap((section) => section.lines).filter((line) => line.lyric)

type Props = {
  /** Every part that has lines. */
  parts: Part[]
  /** The names of all parts there are. */
  names: string[]
  onAdd: (rows: Row[], name: string) => void
  /** Something is being typed, which leaving the page would lose. */
  onTyping: (typing: boolean) => void
}

/** What comes next in the song: a part again, its chords with other words, or one typed from nothing. */
export function AddPart({ parts, names, onAdd, onTyping }: Props) {
  const [wordsFor, setWordsFor] = useState<Part>()
  const [typing, setTyping] = useState('')
  const busy = Boolean(wordsFor || typing)
  useEffect(() => {
    onTyping(busy)
    return () => onTyping(false)
  }, [busy, onTyping])
  // A refrain that is there three times is one choice.
  const choices = parts.filter((part, i) => !isIntro(part.name) && parts.findIndex((other) => other.name === part.name && JSON.stringify(other.rows.slice(1)) === JSON.stringify(part.rows.slice(1))) === i)

  return (
    <div className="add-part">
      {wordsFor ? (
        <NewWords
          key={wordsFor.label}
          part={wordsFor}
          first={nextName(wordsFor.name, names)}
          onBack={() => setWordsFor(undefined)}
          onAdd={(rows, name) => {
            setWordsFor(undefined)
            onAdd(rows, name)
          }}
        />
      ) : typing ? (
        <TypePart
          key={typing}
          name={typing}
          likely={likelyChords(parts.flatMap((part) => part.rows), 8)}
          onBack={() => setTyping('')}
          onAdd={(rows) => {
            setTyping('')
            onAdd(rows, typing)
          }}
        />
      ) : (
        <>
          {choices.map((part) => {
            const words = wordsOf(part)
            return (
              <div key={part.label} className="part-choice" data-part={kindOf(part.name)} role="group" aria-label={part.name}>
                <p>
                  <span className="label">{part.name}</span>
                  <span className={words.length ? 'small muted' : 'chip small muted'}>{words[0]?.lyric ?? 'Only chords'}</span>
                </p>
                <div className="controls-main">
                  <button
                    type="button"
                    className="button label filled"
                    onClick={() => onAdd(copyOf(part.rows, part.name), part.name)}
                  >
                    <Icon name="repeat" /> Repeat
                  </button>
                  {words.length > 0 && (
                    <button type="button" className="button label" onClick={() => setWordsFor(part)}>
                      <Icon name="edit" /> New words
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          <PartNames about={choices.length ? 'Or type a new part:' : 'Type a new part:'} names={names} onName={setTyping} />
        </>
      )}
    </div>
  )
}

/** What the next part is, to type it from nothing. */
export function PartNames({ about, names, onName }: { about: string; names: string[]; onName: (name: string) => void }) {
  return (
    <div role="group" aria-label="A new part">
      <p className="body muted">{about}</p>
      <div className="part-names">
        {namesToAdd(names).map((name) => (
          <button key={name} type="button" className="list-chip label" data-part={kindOf(name)} onClick={() => onName(name)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The chords of a part with other words, seen while they are typed. */
function NewWords({ part, first, onBack, onAdd }: { part: Part; first: string; onBack: () => void; onAdd: (rows: Row[], name: string) => void }) {
  const [name, setName] = useState(first)
  const [text, setText] = useState('')
  const [placed, setPlaced] = useState<Placed>([])
  const [problem, setProblem] = useState('')
  const id = useId()
  const old = wordsOf(part)
  const made = withWords(part.rows, text, placed)
  const lines = text.trim() ? toSections(made.rows).flatMap((section) => section.lines) : []
  /** Which line of words each one is, as lines without words are there too. */
  const nth = (i: number) => lines.slice(0, i).filter((line) => line.lyric).length
  const type = (next: string) => {
    setProblem('')
    setPlaced(keepPlaced(placed, linesOf(text), linesOf(next)))
    setText(next)
  }
  const count = (n: number) => (n === 1 ? 'one line' : `${n} lines`)
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!text.trim()) return setProblem('Type the new words first.')
        onAdd(copyOf(made.rows, name.trim() || first), name.trim() || first)
      }}
    >
      <p className="body muted">
        The chords of {part.name}, with other words. Type one line for each of its {count(old.length)}.
      </p>
      <TextField name="Name of the new part" placeholder={first} value={name} onChange={setName} />
      <div>
        <label className="label" htmlFor={id}>
          New words
        </label>
        <textarea
          id={id}
          className="field body"
          rows={Math.min(10, Math.max(4, old.length + 1))}
          placeholder={old.map((line) => line.lyric).join('\n')}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(event) => type(event.target.value)}
        />
        <p className="small">
          <button type="button" className="text-button" onClick={() => type(old.map((line) => line.lyric).join('\n'))}>
            Start with the words of {part.name}
          </button>
        </p>
      </div>
      {problem && (
        <p role="alert" className="body problem">
          {problem}
        </p>
      )}
      {lines.length > 0 && (
        <div role="region" aria-label="How it looks">
          <p className="small muted">How it looks. Drag a chord to move it.</p>
          <ul className="check-card sheet words-preview">
            {lines.map((line, i) => (
              <li key={i}>
                {line.lyric && line.chords.length && !line.tab ? (
                  <Paper
                    words={line.lyric}
                    chords={line.chords}
                    isClear={isClear}
                    onPlace={(chord, at) => {
                      const next = movedTo(line.chords, chord, at)
                      setPlaced((all) => Array.from({ length: Math.max(all.length, nth(i) + 1) }, (_, n) => (n === nth(i) ? next : all[n])))
                    }}
                  />
                ) : (
                  <StackedLine line={line} index={i} still />
                )}
              </li>
            ))}
          </ul>
          <p role="status" className="small muted">
            {made.left > 0 && `${part.name} has ${count(made.left)} more. Without words, ${made.left === 1 ? 'it is' : 'they are'} left out.`}
            {made.extra > 0 && `The last ${made.extra === 1 ? 'line has' : `${made.extra} lines have`} no chords yet, as ${part.name} is shorter.`}
          </p>
        </div>
      )}
      <div className="controls-main">
        <button type="button" className="button label" onClick={onBack}>
          Go back
        </button>
        <button className="button main label">
          <Icon name="plus" /> Add {name.trim() || first}
        </button>
      </div>
    </form>
  )
}
