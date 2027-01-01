import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { addPart, kindOf, swapParts } from '../songs/parts'
import { alike } from '../songs/bars'
import { usualBars } from '../player/timeline'
import { readDraft, type Draft } from '../songs/draft'
import { addChord, addLine, addWords, besides, duplicate, likelyChords, nextPlace, pairOf, placeChord, removeRows, rowsOfLine, setWords } from '../songs/editRows'
import { changeKind, chordText, isClear, moveChord, NO_HEADING, repeated, startsWithNotes, toBlocks, toSections, type Row, type RowKind } from '../songs/paste'
import type { Section } from '../songs/types'
import { DoneOnTop, Problem, StepPage, type SharedProps } from './AddSong'
import { AddPart } from './AddPart'
import { GuideLink } from './BarsGuide'
import { Icon } from './Icon'
import { LineEditor } from './LineEditor'
import { Preview } from './Preview'
import { StackedLine } from './StackedLine'
import { WordsEditor } from './WordsEditor'

const barsText = (bars: number) => `${bars} ${bars === 1 ? 'bar' : 'bars'}`

/** Until the tempo is known, which is the last step. */
const PREVIEW_BPM = 90

const PreviewButton = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button type="button" className="link label" aria-label={`Preview ${name}`} onClick={onClick}>
    <Icon name="playLine" /> Preview
  </button>
)

type Props = { draft: Draft; onDraft: (draft: Draft) => void; onNext: () => void; onGuide: () => void } & SharedProps
/** `focus` moves the cursor there, for new lines and for keyboards. */
/** What can be open below a part. -1 is the end of the song. */
type Tool = 'copy' | 'add' | 'delete'
const END = -1
type Selected = { row: number; chord?: number; focus?: boolean }

/** Shows what we read, and lets every chord and line be put right. */
export function CheckSong({ draft, onDraft, onNext, onGuide, steps, onDone }: Props) {
  const { rows, skippedTabs } = draft
  const [selected, setSelected] = useState<Selected>()
  const [problem, setProblem] = useState('')
  /** The section that is played, before anything is saved. */
  const [playing, setPlaying] = useState<number>()
  /** What is open below a part of the song, or what was just done there. */
  const [tool, setTool] = useState<{ card: number; kind?: Tool; done?: string } | undefined>(() =>
    // What was being typed is open again. A song from nothing goes on with its next part.
    draft.typing ? { card: draft.typing.card, kind: 'add' } : draft.built && !onDone ? { card: END, kind: 'add' } : undefined,
  )
  /** A new part is being typed. Nothing may lead away from it by mistake. */
  const typing = draft.typing !== undefined
  const closedPart = typing && !(tool?.kind === 'add' && tool.card === draft.typing!.card)
  useEffect(() => {
    if (closedPart) onDraft({ ...draft, typing: undefined })
  }, [closedPart])
  /** The part to bring into view, once it is there. */
  const [jump, setJump] = useState<number>()
  useEffect(() => {
    if (jump === undefined) return
    document.getElementById(`part-${jump}`)?.scrollIntoView({ block: jump === END ? 'start' : 'center' })
    setJump(undefined)
  }, [jump])
  // The line that was just closed gets the focus back.
  const closed = useRef<number>(undefined)
  useEffect(() => {
    if (selected || closed.current === undefined) return
    document.querySelector<HTMLElement>(`[data-row="${closed.current}"]`)?.focus({ preventScroll: true })
    closed.current = undefined
  }, [selected])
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

  /** Reads it again with the tab, so what was changed here starts over too. */
  function useTab() {
    setProblem('')
    setSelected(undefined)
    onDraft(readDraft({ ...draft, playWith: 'tabs' }))
  }

  /** The rows without what was left empty, and what to edit next in them. */
  function tidied(next?: Selected): { rows: Row[]; next?: Selected } {
    const row = selected && rows[selected.row]
    if (!row) return { rows, next }
    const { row: index } = selected
    const without = (from: number, to: number) => ({
      rows: removeRows(rows, from, to),
      next: next && (next.row >= to ? { ...next, row: next.row - (to - from) } : next.row < from ? next : undefined),
    })
    if (row.chords.some((chord) => !chord.name)) {
      const chords = row.chords.filter((chord) => chord.name)
      if (!chords.length) return without(index, index + 1)
      return { rows: rows.map((r, i) => (i === index ? { ...row, chords } : r)), next: next?.row === index ? undefined : next }
    }
    if (row.kind === 'section' ? !row.text.trim() : !row.text.trim() && !row.chords.length) return without(index, index + 1)
    return { rows, next }
  }
  const select = (wanted?: Selected) => {
    const { rows, next } = tidied(wanted)
    setRows(rows, next)
  }
  const close = () => {
    closed.current = selected?.row
    select()
  }

  function editor(at: Selected) {
    const { row: index, chord } = at
    const row = rows[index]!
    const block = blocks.find((b) => b.kind === 'line' && [b.chords, b.lyrics, b.tab].includes(index))
    const line = block?.kind === 'line' ? block : undefined
    const openChord = chord !== undefined ? row.chords[chord] : undefined
    const pair = pairOf(rows, index)
    const whole = rowsOfLine(rows, index)
    const change = (next: Row[]) => setRows(next, { ...at, focus: false })
    const field = (name: string, value: string, onChange: (text: string) => void, look: string) => (
      <input
        key={`${name}-${index}-${chord}`}
        className={`field sheet ${look}`}
        aria-label={name}
        value={value}
        placeholder={name === 'Chord' ? 'Such as Am7' : name}
        autoFocus={at.focus}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize={name.startsWith('Chord') ? 'characters' : 'off'}
        enterKeyHint="done"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && close()}
      />
    )
    const go = ({ rows, ...next }: { rows: Row[]; row: number; chord?: number }) => setRows(rows, { ...next, focus: true })
    return (
      <LineEditor
        title={openChord && !pair ? 'Editing chord' : row.kind === 'section' ? 'Editing section' : 'Editing line'}
        section={row.kind === 'section'}
        others={others(index, pair)}
        {...(row.kind !== 'section' ? barsOf(index) : { onBars: () => {} })}
        onDuplicate={() => go(duplicate(rows, index))}
        onAdd={() => go(addLine(rows, index))}
        onRemove={() => {
          if (openChord && !pair) removeChord(index, chord!)
          // Without its heading, a section joins the one before it.
          else if (row.kind === 'section') setRows(removeRows(rows, index, index + 1))
          else setRows(removeRows(rows, whole.from, whole.to))
        }}
        onClose={close}
      >
        {pair && lineWords(at, pair)}
        {/* Above tab, a chord needs the notes in sight, to see where it goes. */}
        {!pair && line && (
          <div className="line-preview sheet" onClick={(event) => onChord(event, line.chords)}>
            {(!line.line.tab || line.line.lyric || line.line.chords.length > 0) && (
              <StackedLine line={line.line} index={index} isClear={isClear} open={openChord && `${index}-${chord}`} />
            )}
            {line.line.tab && <pre className="check-tab small">{line.line.tab.stave}</pre>}
          </div>
        )}
        {openChord ? (
          <>
            {field(
              'Chord',
              openChord.name,
              (name) => change(named(index, chord!, name)),
              'is-chord',
            )}
            <div className="line-editor-moves">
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
                  <Icon name={by < 0 ? 'back' : 'forward'} /> {name}
                </button>
              ))}
              {pair && (
                <button type="button" className="button label" onClick={() => removeChord(index, chord!, pair)}>
                  Remove chord
                </button>
              )}
            </div>
          </>
        ) : row.kind === 'section' ? (
          field('Section name', row.text, (text) => change(rows.map((r, i) => (i === index ? { ...row, text } : r))), '')
        ) : !pair && row.kind === 'lyrics' ? (
          field('Words', row.text, (text) => change(setWords(rows, index, text)), '')
        ) : null}
      </LineEditor>
    )
  }

  /** The words with their chords above them, both to change. */
  function lineWords(at: Selected, pair: { chords?: number; lyrics?: number }) {
    const { chords, lyrics } = pair
    const words = lyrics === undefined ? '' : rows[lyrics]!.text
    const above = chords === undefined ? [] : rows[chords]!.chords
    const open = at.row === chords ? at.chord : undefined
    const whole = (lyrics ?? chords)!
    return (
      <WordsEditor
        key={chords ?? lyrics}
        words={words}
        chords={above}
        open={open}
        isClear={isClear}
        likely={likelyChords(rows)}
        focusWords={at.focus === true && open === undefined}
        onWords={(text) => {
          if (lyrics !== undefined) setRows(setWords(rows, lyrics, text), { row: lyrics })
          else if (text) setRows(addWords(rows, chords!, text), { row: chords! + 1 })
        }}
        onOpen={(chord) => select(chord === undefined ? { row: whole } : { row: chords!, chord })}
        onAdd={(name, place) => {
          const to = place ?? nextPlace(words, above)
          // Without a name it stays open, to be named.
          const kept = above.filter((c) => c.name)
          const clean = chords === undefined || kept.length === above.length ? rows : rows.map((r, i) => (i === chords ? { ...r, chords: kept } : r))
          const added = lyrics === undefined ? besides(clean, chords!, name, to) : addChord(clean, lyrics, to, name)
          setRows(added.rows, name ? { row: added.row } : { row: added.row, chord: added.chord, focus: true })
        }}
        onName={(name) => {
          const isNew = !above[open!]!.name
          setRows(named(chords!, open!, name), isNew ? { row: chords! } : { row: chords!, chord: open })
        }}
        onPlace={(chord, to) => {
          const moved = placeChord(rows, chords!, chord, to)
          setRows(moved.rows, open === undefined ? { row: chords! } : { row: chords!, chord: moved.chord })
        }}
        onDone={close}
      />
    )
  }
  const named = (row: number, chord: number, name: string) =>
    rows.map((r, i) => {
      if (i !== row) return r
      const chords = r.chords.map((c, n) => (n === chord ? { ...c, name: name.trim() } : c))
      return { ...r, chords, text: chordText(chords) }
    })

  /** For a row that we took for something else. */
  function others(index: number, pair?: { chords?: number; lyrics?: number }) {
    const row = rows[index]!
    const to = (name: string, kind: RowKind, at: number) => ({ name, onChoose: () => setRow(at, changeKind(rows[at]!, kind), { row: at }) })
    if (row.kind === 'section') return [to('Make it a line', 'lyrics', index)]
    if (!pair) return []
    if (pair.chords === undefined) {
      const text = rows[pair.lyrics!]!.text
      const names = text.split(/\s+/).filter(Boolean)
      const likeChords = names.length > 0 && names.filter((name) => /^[A-Ga-g](#|b|m|\d|$)/.test(name)).length >= names.length / 2
      return [...(likeChords ? [to('Read as chords', 'chords', pair.lyrics!)] : []), ...(text.trim() ? [to('Make it a heading', 'section', pair.lyrics!)] : [])]
    }
    return pair.lyrics === undefined && rows[pair.chords]!.text.trim() ? [to('Read as words', 'lyrics', pair.chords)] : []
  }

  /** The bars belong to the whole line, so they sit on its first row. */
  function barsOf(index: number) {
    const block = blocks.find((b) => b.kind === 'line' && (b.chords === index || b.lyrics === index || b.tab === index))
    if (block?.kind !== 'line') return { bars: 1, onBars: () => {} }
    const first = (block.tab ?? block.chords ?? block.lyrics)!
    return {
      bars: block.line.bars ?? usual(block.line),
      onBars: (bars: number) => setRow(first, { ...rows[first]!, bars }, { ...selected!, focus: false }),
    }
  }

  /** The line stays open, for the next change. */
  function removeChord(index: number, chord: number, pair?: { lyrics?: number }) {
    const row = rows[index]!
    const chords = row.chords.filter((_, i) => i !== chord)
    if (chords.length) return setRow(index, { ...row, chords, text: chordText(chords) }, { row: index })
    const bars = row.bars
    const left = removeRows(rows, index, index + 1)
    // The words take over how long the line lasts.
    if (pair?.lyrics !== undefined) setRows(left.map((r, i) => (i === index && bars ? { ...r, bars } : r)), { row: index })
    else setRows(left)
  }

  /** Opens the chord that was pressed, if it was one. */
  function onChord(event: MouseEvent, row?: number) {
    const id = (event.target as Element).closest<HTMLElement>('[data-chord]')?.dataset.chord
    if (!id || row === undefined) return false
    select({ row, chord: Number(id.split('-')[1]), focus: event.detail === 0 })
    return true
  }

  const cards: { section?: { row: number; name: string }; lines: ReactNode[] }[] = []
  const names: Section[] = []
  /** For each section, the row that holds the bars of each of its lines. */
  const barRows: number[][] = []
  for (const block of blocks) {
    if (block.kind === 'section') {
      cards.push({ section: block, lines: [] })
      names.push({ name: block.name, lines: [] })
      barRows.push([])
      continue
    }
    if (!cards.length) {
      cards.push({ lines: [] })
      names.push({ name: NO_HEADING, lines: [] })
      barRows.push([])
    }
    names.at(-1)!.lines.push(block.line)
    barRows.at(-1)!.push((block.tab ?? block.chords ?? block.lyrics)!)
    const first = (block.chords ?? block.tab ?? block.lyrics)!
    const isOpen = selected && [block.chords, block.lyrics, block.tab].includes(selected.row)
    const whole = { row: block.tab ?? block.lyrics ?? block.chords! }
    cards.at(-1)!.lines.push(
      isOpen ? (
        <li key={first} className="editing">
          {editor(selected)}
        </li>
      ) : (
        <li key={first}>
          <div
            className="check-line"
            onClick={(event) => onChord(event, block.chords) || select({ ...whole, focus: event.detail === 0 })}
          >
            <div>
              {(!block.line.tab || block.line.lyric || block.line.chords.length > 0) && (
                <StackedLine line={block.line} index={first} isClear={isClear} />
              )}
              {block.line.tab && <pre className="check-tab small">{block.line.tab.stave}</pre>}
            </div>
            <span className="line-bars small muted">{barsText(block.line.bars ?? usual(block.line))}</span>
            <button type="button" className="line-button label" data-row={whole.row}>
              Change this line
            </button>
          </div>
        </li>
      ),
    )
  }

  const atEnd = tool?.card === END && tool.kind === 'add'

  /** Whether there is a song to go on with. */
  function leave() {
    const { rows } = tidied()
    setRows(rows)
    const good = toSections(rows).length > 0
    if (!good) setProblem(onDone ? 'There are no lines left to play. Add one, or undo your changes.' : 'There are no lines left to play. Go back and paste the song again.')
    return good
  }

  /** One section as a song of its own, with each line as long as it is in the whole song. */
  function sectionSong(i: number) {
    const { name, lines } = names[i]!
    const { capo, key, originalArtist, title, beatsPerBar, barsPerLine } = draft.details
    return {
      id: 'preview',
      title: title.trim() || 'Your song',
      originalArtist: originalArtist.trim() || undefined,
      rights: 'private' as const,
      key: key || undefined,
      capo,
      bpm: draft.bpm ?? PREVIEW_BPM,
      beatsPerBar,
      barsPerLine,
      pickupBeats: 0,
      sections: [{ name, lines: lines.map((line) => ({ ...line, bars: line.bars ?? usual(line) })) }],
    }
  }
  const preview = (i: number) => {
    const { rows } = tidied()
    setRows(rows)
    setPlaying(i)
  }

  const notes = startsWithNotes(names)
  const barsIn = (i: number) => names[i]!.lines.map((line) => line.bars ?? usual(line))
  /** With a number when another part has the same name, and "this part" for one without. */
  const labelOf = (i: number) => {
    const name = cards[i]!.section ? names[i]!.name : 'the first part'
    const same = names.flatMap((other, n) => (other.name === names[i]!.name ? [n] : []))
    return same.length > 1 ? `${name} (${same.indexOf(i) + 1} of ${same.length})` : name
  }
  /** Every other part that has lines. Those with the same chords come first. */
  const sources = (i: number) => {
    const twins = alike(names, i)
    const others = names.flatMap(({ lines }, n) => (n !== i && lines.length && !(n === 0 && notes) ? [n] : []))
    return [...others.filter((n) => twins.includes(n)), ...others.filter((n) => !twins.includes(n))].map((n) => ({ from: n, twin: twins.includes(n) }))
  }
  function copyBars(from: number, to: number) {
    const bars = barsIn(from)
    const lines = barRows[to]!
    const next = new Map(lines.slice(0, bars.length).map((row, line) => [row, bars[line]!]))
    setRows(rows.map((row, i) => (next.has(i) ? { ...row, bars: next.get(i)! } : row)))
    const some = lines.length > bars.length ? ` ${labelOf(from)} has ${bars.length === 1 ? 'one line' : `${bars.length} lines`}, so the rest stays as it was.` : ''
    setTool({ card: to, done: `Copied the bars of ${labelOf(from)}.${some}` })
  }
  const startOf = (i: number) => cards[i]?.section?.row ?? (i === 0 ? 0 : rows.length)
  function openTool(card: number, kind: Tool) {
    // An open line is closed first, so the rows stay where they are.
    if (selected) select()
    setTool(tool?.card === card && tool.kind === kind ? undefined : { card, kind })
  }
  function deleteSection(i: number) {
    setTool(undefined)
    setRows(removeRows(rows, startOf(i), startOf(i + 1)))
  }

  /** The first part that can have others around it. */
  const firstPart = notes || !cards[0]?.section ? 1 : 0
  function movePart(i: number, by: -1 | 1) {
    if (selected) select()
    const upper = by < 0 ? i - 1 : i
    setRows(swapParts(rows, startOf(upper), startOf(upper + 1), startOf(upper + 2)))
    setTool({ card: i + by, done: `Moved ${by < 0 ? 'up' : 'down'}.` })
    setJump(i + by)
  }
  const parts = names.flatMap(({ name, lines }, i) => {
    if (!lines.length || (i === 0 && notes)) return []
    return [{ name: cards[i]!.section ? name : 'Verse', label: labelOf(i), rows: rows.slice(startOf(i), startOf(i + 1)) }]
  })
  /** After the part `card`, or at the end of the song. */
  const adder = (card: number) => (
    <AddPart
      parts={parts}
      names={names.map(({ name }) => name)}
      typing={draft.typing}
      onTyping={(part) => onDraft({ ...draft, typing: part && { ...part, card } })}
      onAdd={(part, name) => {
        const at = card === END ? rows.length : startOf(card + 1)
        const index = card === END ? cards.length : card + 1
        setProblem('')
        setSelected(undefined)
        onDraft({ ...draft, rows: addPart(rows, at, part), typing: undefined })
        if (card === END) {
          // It was added out of sight, so show what was done and ask for the next.
          setTool({ card: END, kind: 'add', done: `Added ${name}. What comes next?` })
          return setJump(END)
        }
        setTool({ card: index, done: `Added ${name}.` })
        setJump(index)
      }}
    />
  )

  /** For a whole part of the song: its bars, what follows it, its place, and deleting it. */
  function sectionTools(i: number) {
    const own = tool?.card === i ? tool : undefined
    const name = labelOf(i)
    const lines = names[i]!.lines.length
    return (
      <>
        <div className="section-tools">
          {lines > 0 && sources(i).length > 0 && (
            <button type="button" className="small" aria-label={`Copy bars to ${name}`} aria-expanded={own?.kind === 'copy'} onClick={() => openTool(i, 'copy')}>
              <Icon name="copy" /> Copy bars
            </button>
          )}
          <button type="button" className="small" aria-label={own?.kind === 'add' ? `Cancel adding after ${name}` : `Add new after ${name}`} aria-expanded={own?.kind === 'add'} onClick={() => openTool(i, 'add')}>
            <Icon name={own?.kind === 'add' ? 'close' : 'plusCircle'} /> {own?.kind === 'add' ? 'Cancel' : 'Add new'}
          </button>
          {i > firstPart && (
            <button type="button" className="small" aria-label={`Move ${name} up`} onClick={() => movePart(i, -1)}>
              <Icon name="up" />
            </button>
          )}
          {i >= firstPart && i < cards.length - 1 && (
            <button type="button" className="small" aria-label={`Move ${name} down`} onClick={() => movePart(i, 1)}>
              <Icon name="down" />
            </button>
          )}
          {cards.length > 1 && (
            <button type="button" className="small" aria-label={`Delete ${name}`} aria-expanded={own?.kind === 'delete'} onClick={() => openTool(i, 'delete')}>
              <Icon name="delete" /> Delete
            </button>
          )}
        </div>
        {own?.kind === 'copy' && (
          <div className="copy-from" role="group" aria-label={`Copy bars to ${name}`}>
            <p className="body muted">Which part has the bars you want in {name}?</p>
            {sources(i).map(({ from, twin }) => (
              <button key={from} type="button" className="button label" onClick={() => copyBars(from, i)}>
                {labelOf(from)}
                <span className="small muted">{names[from]!.lines.find((line) => line.lyric)?.lyric ?? 'Only chords'}</span>
                {twin && <span className="chip small">Same chords</span>}
              </button>
            ))}
          </div>
        )}
        {own?.kind === 'add' && adder(i)}
        {own?.kind === 'delete' && (
          <div className="step" role="group" aria-label={`Delete ${name}`}>
            <p className="body">
              Delete {name}
              {lines > 0 && ` and its ${lines === 1 ? 'line' : `${lines} lines`}`}?
            </p>
            <div className="controls-main">
              <button type="button" className="button label" autoFocus onClick={() => setTool(undefined)}>
                Keep it
              </button>
              <button type="button" className="button label danger" onClick={() => deleteSection(i)}>
                Delete it
              </button>
            </div>
          </div>
        )}
        <p role="status" className={own?.done ? 'small muted' : 'visually-hidden'}>
          {own?.done}
        </p>
      </>
    )
  }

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
      title={onDone ? 'Edit song' : draft.built ? 'Your song so far' : 'Does this look right?'}
      steps={steps}
      // An open line has a Done of its own.
      top={!selected && !typing && <DoneOnTop onDone={onDone} />}
      className="with-bar"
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
      <GuideLink onOpen={onGuide} />
      {names.length > 2 && (
        <nav aria-label="The order of the song">
          <ol className="song-order">
            {names.map((_, i) =>
              i === 0 && notes ? null : (
                <li key={i}>
                  <button type="button" className="small" onClick={() => setJump(i)}>
                    {cards[i]!.section ? names[i]!.name : 'First part'}
                  </button>
                </li>
              ),
            )}
          </ol>
        </nav>
      )}
      {cards.map(({ section, lines }, i) => (
        <section key={i} id={`part-${i}`} className="check-section" data-part={section && kindOf(section.name)}>
          {!section && lines.length > 0 && !notes && (
            <div className="section-head">
              <PreviewButton name="this part" onClick={() => preview(i)} />
            </div>
          )}
          {section && (
            <>
              <div className="section-head">
              <h2>
                <button
                  type="button"
                  className="heading-button label"
                  aria-expanded={selected?.row === section.row}
                  data-row={section.row}
                  onClick={(event) => (selected?.row === section.row ? close() : select({ row: section.row, focus: event.detail === 0 }))}
                >
                  {section.name}
                </button>
              </h2>
              {lines.length > 0 && !(i === 0 && notes) && <PreviewButton name={section.name} onClick={() => preview(i)} />}
              </div>
              {selected?.row === section.row && <div className="check-card editing">{editor(selected)}</div>}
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
          {!(i === 0 && notes) && sectionTools(i)}
        </section>
      ))}
      {parts.length > 0 && (
        <section className="add-at-end" id={`part-${END}`} aria-label="Add a part">
          <button type="button" className="button label" aria-expanded={atEnd} onClick={() => openTool(END, 'add')}>
            <Icon name={atEnd ? 'close' : 'plus'} /> {atEnd ? 'Cancel' : 'Add a part'}
          </button>
          <p role="status" className={atEnd ? 'body muted' : 'visually-hidden'}>
            {atEnd && (tool.done ?? 'What comes next in the song?')}
          </p>
          {atEnd && names.length > 2 && (
            <p className="small muted">
              So far: {names.flatMap(({ name }, i) => (i === 0 && notes ? [] : [cards[i]!.section ? name : 'First part'])).join(' → ')}
            </p>
          )}
          {atEnd && adder(END)}
        </section>
      )}
      <Problem>{problem}</Problem>
      {playing !== undefined && names[playing]?.lines.length && (
        <Preview
          song={sectionSong(playing)}
          onBars={(line, bars) => {
            const row = barRows[playing]![line]!
            setRow(row, { ...rows[row]!, bars })
          }}
          onClose={() => setPlaying(undefined)}
        />
      )}
      <div className="bottom-bar" hidden={typing}>
        <button
          type="button"
          className="button main label"
          onClick={() => {
            if (leave()) (onDone ?? onNext)()
          }}
        >
          {onDone ? 'Done editing' : 'Looks right'}
        </button>
      </div>
    </StepPage>
  )
}
