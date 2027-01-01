import { useId, useState } from 'react'
import type { Typing } from '../songs/draft'
import { copyOf, isIntro, kindOf, namesToAdd, nextName, withWords } from '../songs/parts'
import { likelyChords } from '../songs/editRows'
import { toSections, type Row } from '../songs/paste'
import { TextField } from './AddSong'
import { Icon } from './Icon'
import { TypePart } from './TypePart'
import { StackedLine } from './StackedLine'

export type Part = { name: string; label: string; rows: Row[] }

const wordsOf = (part: Part) => toSections(part.rows).flatMap((section) => section.lines).filter((line) => line.lyric)

/** As `Typing`, without where it goes. */
export type NewPart = Typed | Words
export type Typed = { name: string; lyrics: string; chords: string[] }
type Words = { chordsOf: string; name: string; text: string }

type Props = {
  /** Every part that has lines. */
  parts: Part[]
  /** The names of all parts there are. */
  names: string[]
  onAdd: (rows: Row[], name: string) => void
  /** What is typed so far. Kept with the song, so that closing the app loses nothing. */
  typing?: Typing
  onTyping: (typing?: NewPart) => void
}

/** What comes next in the song: a part again, its chords with other words, or one typed from nothing. */
export function AddPart({ parts, names, onAdd, typing, onTyping }: Props) {
  const words = typing && 'chordsOf' in typing ? typing : undefined
  const wordsFor = words && parts.find((part) => part.label === words.chordsOf)
  const typed = typing && 'lyrics' in typing ? typing : undefined
  // A refrain that is there three times is one choice.
  const choices = parts.filter((part, i) => !isIntro(part.name) && parts.findIndex((other) => other.name === part.name && JSON.stringify(other.rows.slice(1)) === JSON.stringify(part.rows.slice(1))) === i)

  return (
    <div className="add-part">
      {words && wordsFor ? (
        <NewWords
          key={wordsFor.label}
          part={wordsFor}
          first={nextName(wordsFor.name, names)}
          value={words}
          onChange={onTyping}
          onBack={() => onTyping()}
          onAdd={onAdd}
        />
      ) : typed ? (
        <TypePart
          key={typed.name}
          value={typed}
          onChange={onTyping}
          likely={likelyChords(parts.flatMap((part) => part.rows), 8)}
          onBack={() => onTyping()}
          onAdd={(rows) => onAdd(rows, typed.name)}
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
                    <button type="button" className="button label" onClick={() => onTyping({ chordsOf: part.label, name: nextName(part.name, names), text: '' })}>
                      <Icon name="edit" /> New words
                    </button>
                  )}
                </div>
              </div>
            )
          })}
          <PartNames about={choices.length ? 'Or type a new part:' : 'Type a new part:'} names={names} onName={(name) => onTyping({ name, lyrics: '', chords: [''] })} />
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
function NewWords({ part, first, value, onChange, onBack, onAdd }: { part: Part; first: string; value: Words; onChange: (value: Words) => void; onBack: () => void; onAdd: (rows: Row[], name: string) => void }) {
  const { name, text } = value
  const setText = (text: string) => onChange({ ...value, text })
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
      <TextField name="Name of the new part" placeholder={first} value={name} onChange={(name) => onChange({ ...value, name })} />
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
          Go back
        </button>
        <button className="button main label">
          <Icon name="plus" /> Add {name.trim() || first}
        </button>
      </div>
    </form>
  )
}
