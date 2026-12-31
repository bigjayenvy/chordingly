import { useId, useState } from 'react'
import { copyOf, emptyPart, nextName, withWords } from '../songs/parts'
import { toSections, type Row } from '../songs/paste'
import { TextField } from './AddSong'
import { Icon } from './Icon'
import { StackedLine } from './StackedLine'

export type Part = { name: string; label: string; rows: Row[] }

const EMPTY = ['Verse', 'Refrain', 'Chorus', 'Bridge', 'Solo', 'Outro']
const wordsOf = (part: Part) => toSections(part.rows).flatMap((section) => section.lines).filter((line) => line.lyric)

type Props = {
  /** Every part that has lines. */
  parts: Part[]
  /** The names of all parts there are. */
  names: string[]
  /** `open` is for an empty one, which is filled in next. */
  onAdd: (rows: Row[], name: string, open?: boolean) => void
}

/** What comes next in the song: a part again, its chords with other words, or an empty one. */
export function AddPart({ parts, names, onAdd }: Props) {
  const [wordsFor, setWordsFor] = useState<Part>()
  // A refrain that is there three times is one choice.
  const choices = parts.filter((part, i) => parts.findIndex((other) => other.name === part.name && JSON.stringify(other.rows.slice(1)) === JSON.stringify(part.rows.slice(1))) === i)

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
      ) : (
        <>
          {choices.map((part) => {
            const words = wordsOf(part)
            return (
              <div key={part.label} className="part-choice" role="group" aria-label={part.name}>
                <p>
                  <span className="label">{part.name}</span>
                  <span className="small muted">{words[0]?.lyric ?? 'Only chords'}</span>
                </p>
                <div className="controls-main">
                  <button
                    type="button"
                    className="button label"
                    onClick={() => onAdd(copyOf(part.rows, part.name), part.name)}
                  >
                    Repeat
                  </button>
                  {words.length > 0 && (
                    <button type="button" className="button label" onClick={() => setWordsFor(part)}>
                      New words
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          <div role="group" aria-label="An empty part">
            <p className="small muted">Or start an empty part:</p>
            <div className="part-names">
              {EMPTY.map((name) => {
                const next = names.some((other) => other.toLowerCase().startsWith(name.toLowerCase())) && name === 'Verse' ? nextName(name, names) : name
                return (
                  <button key={name} type="button" className="list-chip label" onClick={() => onAdd(emptyPart(next), next, true)}>
                    {next}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** The chords of a part with other words, seen while they are typed. */
function NewWords({ part, first, onBack, onAdd }: { part: Part; first: string; onBack: () => void; onAdd: (rows: Row[], name: string) => void }) {
  const [name, setName] = useState(first)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const id = useId()
  const old = wordsOf(part)
  const made = withWords(part.rows, text)
  const lines = text.trim() ? toSections(made.rows).flatMap((section) => section.lines) : []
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
          onChange={(event) => {
            setProblem('')
            setText(event.target.value)
          }}
        />
        <p className="small">
          <button type="button" className="text-button" onClick={() => setText(old.map((line) => line.lyric).join('\n'))}>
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
          <p className="small muted">How it looks. You can move a chord after adding it.</p>
          <ul className="check-card sheet words-preview">
            {lines.map((line, i) => (
              <li key={i}>
                <StackedLine line={line} index={i} still />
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
          Cancel
        </button>
        <button className="button label">
          <Icon name="plus" /> Add {name.trim() || first}
        </button>
      </div>
    </form>
  )
}
