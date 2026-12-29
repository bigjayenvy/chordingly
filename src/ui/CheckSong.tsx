import { useState, type ReactNode } from 'react'
import { usualBars } from '../player/timeline'
import { readDraft, type Draft } from '../songs/draft'
import { changeKind, isClear, moveChord, NO_HEADING, repeated, startsWithNotes, toBlocks, toSections, type Row, type RowKind } from '../songs/paste'
import type { Section } from '../songs/types'
import { Problem, StepPage } from './AddSong'
import { StackedLine } from './StackedLine'

type Props = { draft: Draft; onDraft: (draft: Draft) => void; onNext: () => void }
type Selected = { row: number; chord?: number }

const KINDS: [RowKind, string][] = [
  ['chords', 'Chords'],
  ['lyrics', 'Lyrics'],
  ['section', 'Section'],
]

/** Shows what we read, and lets every chord and line be put right. */
export function CheckSong({ draft, onDraft, onNext }: Props) {
  const { rows, skippedTabs } = draft
  const [selected, setSelected] = useState<Selected>()
  const [problem, setProblem] = useState('')
  const blocks = toBlocks(rows)
  const unclear = rows.flatMap((row) => row.chords).filter((chord) => !isClear(chord.name)).length
  const usual = usualBars(toSections(rows), draft.details.barsPerLine)
  const hasChords = rows.some((row) => row.chords.length || row.kind === 'tab')

  function setRows(next: Row[], keep?: Selected) {
    setProblem('')
    setSelected(keep)
    onDraft({ ...draft, rows: next })
  }
  const setRow = (index: number, row: Row, keep?: Selected) =>
    setRows(rows.map((r, i) => (i === index ? row : r)), keep)
  const removeRow = (index: number) =>
    // The line below must not join up with the chords above the one that went.
    setRows(rows.map((r, i) => (i === index + 1 ? { ...r, gap: true } : r)).filter((_, i) => i !== index))

  /** Reads it again with the tab, so what was changed here starts over too. */
  function useTab() {
    setProblem('')
    setSelected(undefined)
    onDraft(readDraft({ ...draft, playWith: 'tabs' }))
  }

  const toggle = (next: Selected) =>
    setSelected(selected?.row === next.row && selected.chord === next.chord ? undefined : next)

  function editor({ row: index, chord }: Selected) {
    const row = rows[index]!
    const at = chord !== undefined ? row.chords[chord] : undefined
    return (
      <div className="editor" role="group" aria-label={at ? `Change ${at.name || 'chord'}` : 'Change this line'}>
        {at && (
          <>
            <label className="body">
              <span className="label">Chord</span>
              <input
                className="field body"
                value={at.name}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                onChange={(event) => {
                  const chords = row.chords.map((c) => (c === at ? { ...c, name: event.target.value.trim() } : c))
                  setRow(index, { ...row, chords }, { row: index, chord })
                }}
                onKeyDown={(event) => event.key === 'Enter' && close()}
              />
            </label>
            <div className="controls-main">
              {([['Move left', -1], ['Move right', 1]] as const).map(([name, by]) => (
                <button
                  key={name}
                  type="button"
                  className="button label"
                  onClick={() => {
                    const moved = moveChord(rows, index, chord!, by)
                    setRows(moved.rows, { row: index, chord: moved.chord })
                  }}
                >
                  {name}
                </button>
              ))}
              <button type="button" className="button label" onClick={() => removeChord(index, chord!)}>
                Delete
              </button>
            </div>
          </>
        )}
        {/* A tab is what it is. It can only be removed, or last longer. */}
        {row.kind !== 'tab' && <fieldset className="theme-switch">
          <legend className="label">This line is</legend>
          {KINDS.map(([kind, name]) => (
            <label key={kind} className="theme-option label">
              <input
                type="radio"
                name="kind"
                checked={row.kind === kind}
                onChange={() => setRow(index, changeKind(row, kind), { row: index })}
              />
              {name}
            </label>
          ))}
        </fieldset>}
        {row.kind !== 'section' && <Bars {...barsOf(index)} />}
        <div className="controls-main">
          {!at && (
            <button type="button" className="button label" onClick={() => removeRow(index)}>
              Remove line
            </button>
          )}
          <button type="button" className="button label" onClick={close}>
            Done
          </button>
        </div>
      </div>
    )
  }

  /** The bars belong to the whole line, so they sit on its first row. */
  function barsOf(index: number) {
    const block = blocks.find((b) => b.kind === 'line' && (b.chords === index || b.lyrics === index || b.tab === index))
    if (block?.kind !== 'line') return { bars: 1, onChange: () => {} }
    const first = (block.tab ?? block.chords ?? block.lyrics)!
    return {
      bars: block.line.bars ?? usual(block.line),
      onChange: (bars: number) => setRow(first, { ...rows[first]!, bars }, selected),
    }
  }

  function removeChord(index: number, chord: number) {
    const row = rows[index]!
    const chords = row.chords.filter((_, i) => i !== chord)
    if (chords.length) setRow(index, { ...row, chords })
    else removeRow(index)
  }

  /** An emptied chord means it should go. */
  function close() {
    const name = selected?.chord !== undefined && rows[selected.row]?.chords[selected.chord]?.name
    if (name === '') removeChord(selected!.row, selected!.chord!)
    else setSelected(undefined)
  }

  const cards: { section?: { row: number; name: string }; lines: ReactNode[] }[] = []
  const names: Section[] = []
  for (const block of blocks) {
    if (block.kind === 'section') {
      cards.push({ section: block, lines: [] })
      names.push({ name: block.name, lines: [] })
      continue
    }
    if (!cards.length) {
      cards.push({ lines: [] })
      names.push({ name: NO_HEADING, lines: [] })
    }
    names.at(-1)!.lines.push(block.line)
    const first = (block.chords ?? block.tab ?? block.lyrics)!
    const isOpen = selected && [block.chords, block.lyrics, block.tab].includes(selected.row)
    const whole = { row: block.tab ?? block.lyrics ?? block.chords! }
    cards.at(-1)!.lines.push(
      <li key={first}>
        <div
          className={isOpen ? 'check-line open' : 'check-line'}
          onClick={(event) => {
            const chord = (event.target as Element).closest<HTMLElement>('[data-chord]')?.dataset.chord
            toggle(chord ? { row: block.chords!, chord: Number(chord.split('-')[1]) } : whole)
          }}
        >
          {(!block.line.tab || block.line.lyric || block.line.chords.length > 0) && (
            <StackedLine
              line={block.line}
              index={first}
              isClear={isClear}
              open={isOpen && selected.chord !== undefined ? `${selected.row}-${selected.chord}` : undefined}
            />
          )}
          {block.line.tab && <pre className="check-tab small">{block.line.tab.stave}</pre>}
          <button type="button" className="line-button label">
            Change this line
          </button>
        </div>
        {isOpen && editor(selected)}
      </li>,
    )
  }

  const notes = startsWithNotes(names)
  function deleteNotes() {
    const noteBlocks = blocks.slice(0, blocks.findIndex((block, i) => i > 0 && block.kind === 'section'))
    const gone = noteBlocks.flatMap((block) => (block.kind === 'section' ? block.row : (block.lyrics ?? [])))
    setRows(rows.filter((_, i) => !gone.includes(i)))
  }
  /** Gives the notes a heading of their own, which makes them part of the song. */
  function keepNotes() {
    const heading: Row = { kind: 'section', text: 'Verse', chords: [], gap: true }
    setRows([heading, ...(rows[0]!.kind === 'section' ? rows.slice(1) : rows)])
  }

  return (
    <StepPage
      title="Does this look right?"
      intro={
        <>
          <p role="status">
            {!hasChords
              ? "We couldn't find any chords. Tap a line to change what it is."
              : unclear === 1
                ? 'One chord needs a look. Tap it to fix.'
                : unclear
                  ? `${unclear} chords need a look. Tap them to fix.`
                  : 'Tap a chord or a line to change it.'}
          </p>
          {draft.leftOutTab && (
            <p>
              There's guitar tab in this song, and we left it out.{' '}
              <button type="button" className="text-button" onClick={useTab}>
                Use the tab
              </button>
            </p>
          )}
          {skippedTabs && <p>We skipped some guitar tab we couldn't read. It needs a line for each string.</p>}
        </>
      }
    >
      {cards.map(({ section, lines }, i) => (
        <section key={i} className="check-section">
          {section && (
            <>
              <h2>
                <button
                  type="button"
                  className="heading-button label"
                  aria-expanded={selected?.row === section.row}
                  onClick={() => toggle({ row: section.row })}
                >
                  {section.name}
                </button>
              </h2>
              {selected?.row === section.row && editor(selected)}
            </>
          )}
          {i === 0 && notes && (
            <div className="notes">
              <p className="body muted">These look like notes about the song, so we won't play them. Delete them, or keep them in the song?</p>
              <div className="controls-main">
                <button type="button" className="button label" onClick={deleteNotes}>
                  Delete
                </button>
                <button type="button" className="button label" onClick={keepNotes}>
                  Keep
                </button>
              </div>
            </div>
          )}
          {lines.length > 0 ? (
            <ul className="check-card sheet">{lines}</ul>
          ) : (
            <p className="body muted">
              {repeated(names, i) ? `Plays ${repeated(names, i)!.name} again.` : 'Nothing under this one, so we skip it.'}
            </p>
          )}
        </section>
      ))}
      <Problem>{problem}</Problem>
      <button
        type="button"
        className="button main label"
        onClick={() => {
          if (toSections(rows).length) onNext()
          else setProblem('There are no lines left to play. Go back and paste the song again.')
        }}
      >
        Looks right
      </button>
    </StepPage>
  )
}

const MOST_BARS = 32

/** For a line that takes longer or shorter than the rest, such as an intro. */
function Bars({ bars, onChange }: { bars: number; onChange: (bars: number) => void }) {
  return (
    <div role="group" aria-label="How long this line lasts">
      <p className="label" role="status">
        Lasts {bars} {bars === 1 ? 'bar' : 'bars'}
      </p>
      <div className="controls-main">
        <button type="button" className="button label" onClick={() => onChange(Math.max(1, bars - 1))}>
          Shorter
        </button>
        <button type="button" className="button label" onClick={() => onChange(Math.min(MOST_BARS, bars + 1))}>
          Longer
        </button>
      </div>
    </div>
  )
}
