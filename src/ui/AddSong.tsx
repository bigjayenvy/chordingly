import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { MAJOR_KEYS, MINOR_KEYS } from '../chords/names'
import { addTap, tappedBpm, TAPS_NEEDED } from '../player/tapTempo'
import { saveTabs } from '../player/preferences'
import { BPM_STEP, MAX_BPM, MIN_BPM } from '../player/transport'
import { draftTitle, hasContent, isNewText, readDraft, rowsInNewKey, settled, startedWith, toSong, withKey, type Details, type Draft } from '../songs/draft'
import { lookupKey } from '../songs/lookup'
import { composerSearchUrl } from '../songs/search'
import { ALL_TUNINGS, isTuning, tuningName, tuningNotes } from '../songs/tuning'
import type { Song } from '../songs/types'
import { likelyChords } from '../songs/editRows'
import { addPart } from '../songs/parts'
import type { Row } from '../songs/paste'
import { PartNames, type Typed } from './AddPart'
import { TypePart } from './TypePart'
import { BarsGuide, guideIsOff, GuideLink } from './BarsGuide'
import { CheckSong } from './CheckSong'
import { fileAddress, readLink } from '../songs/fromLink'
import { Icon, type IconName } from './Icon'
import { PageTop } from './NavBar'
import { PictureField } from './PictureField'
import { SlowerFaster } from './SlowerFaster'
import { TempoCheck } from './TempoCheck'
import { Steps } from './Steps'
import { address, finishSteps, goTo, replaceWith, type AddStep, type EditStep, type Route } from './useRoute'
import { useAutosave } from './useAutosave'
import { useLookup, type Lookup } from './useLookup'
import { useScreen } from './useScreen'

type StepProps = { draft: Draft; onDraft: (draft: Draft) => void }
type Props = StepProps & {
  step: AddStep
  /** Set when changing a saved song, which starts at the check. */
  editing?: string
  onSave: (song: Song) => Promise<void>
  onSaved: () => void
  /** Throws away the song that was being added. */
  onStartOver?: () => void
  /** Where to go at the end, when that isn't the song. */
  after?: Route
}
type NextProps = { onNext: () => void }
export type SharedProps = {
  /** Leads to the other steps. */
  steps: ReactNode
  /** Only for a song that exists already. It is saved by itself. */
  onDone?: () => void
}

/** Paste, check, details, tempo. Only the title and artist are ever sent, to look the song up. */
export function AddSong({ step, editing, draft, onDraft, onSave, onSaved, onStartOver, after }: Props) {
  const to = (step: EditStep): Route => (editing ? { screen: 'edit', id: editing, step } : { screen: 'add', step })
  const depth = useDepth(address(editing ? to(step as EditStep) : { screen: 'add', step }))
  const next = (step: EditStep) => {
    depth.next.current = depth.now() + 1
    goTo(to(step))
  }
  const jump = (step: EditStep) => {
    depth.next.current = depth.now()
    replaceWith(to(step))
  }
  const { change, autosave, undone } = useAutosave(draft, onDraft, onSave, editing)
  const lookup = useLookup(draft, change, step === 'details')
  // A key chosen in the details moves the chords, however that step is left.
  const settle = useEffectEvent(() => {
    const now = settled(draft)
    if (now !== draft) onDraft(now)
  })
  const nameKey = useEffectEvent(() => {
    const now = withKey(draft)
    if (now !== draft) onDraft(now)
  })
  useEffect(() => {
    if (step !== 'details') settle()
    else nameKey()
  }, [step])
  // This stays while the player goes from step to step, so it opens once a visit.
  const [guide, setGuide] = useState(() => !guideIsOff())
  const openGuide = () => setGuide(true)
  // From an earlier visit, so say that it is still here.
  const [kept, setKept] = useState(() => !editing && hasContent(draft))
  // Without a song there is nothing to check yet.
  const lost = step !== 'paste' && !draft.rows.length && !editing
  useEffect(() => {
    if (lost) replaceWith({ screen: 'add', step: 'paste' })
  }, [lost])
  if (lost) return null

  // The page before the first of these is where the song is shown.
  const leave = (id: string) => finishSteps(depth.now() - (editing ? 0 : 1), after ?? { screen: 'song', id }, onSaved)
  const shared = {
    draft,
    onDraft: change,
    steps: <Steps at={step as EditStep} onJump={jump} autosave={autosave} />,
    onDone: editing ? () => leave(editing) : undefined,
  }
  return (
    <>
      {step === 'check' ? (
        <CheckSong key={undone} {...shared} onNext={() => next('details')} onGuide={openGuide} />
      ) : step === 'details' ? (
        <DetailsStep {...shared} lookup={lookup} onNext={() => next('tempo')} />
      ) : step === 'tempo' ? (
        <TempoStep key={undone} {...shared} onSave={onSave} onSaved={leave} />
      ) : (
        <PasteStep draft={draft} onDraft={onDraft} onNext={() => next('check')} onGuide={openGuide}
          kept={kept}
          onStartOver={() => {
            setKept(false)
            onStartOver?.()
          }}
        />
      )}
      {guide && <BarsGuide onClose={() => setGuide(false)} />}
    </>
  )
}

/**
 * How many pages of the browser's history these steps take up, to leave them
 * all behind at the end. Kept with each page, so going back and reloading
 * don't lose count.
 */
function useDepth(page: string) {
  const next = useRef(1)
  const now = () => (history.state as { depth?: number } | null)?.depth ?? 1
  useLayoutEffect(() => {
    if ((history.state as { depth?: number } | null)?.depth) return
    history.replaceState({ depth: next.current }, '')
  }, [page])
  return { next, now }
}

export function StepPage({ title, screen = typeof title === 'string' ? title : '', intro, back, top, steps, className = '', children }: {
  title: ReactNode
  /** A general name for the page, when the title is a song's. */
  screen?: string
  intro: ReactNode
  back?: () => void
  /** Beside Back. */
  top?: ReactNode
  /** Leads to the other steps. */
  steps?: ReactNode
  className?: string
  children: ReactNode
}) {
  useScreen(screen)
  return (
    <main className={`page ready ${className}`}>
      <PageTop onBack={back ?? (() => history.back())}>{top}</PageTop>
      {steps}
      <header>
        <h1 className="title">{title}</h1>
        <div className="body muted">{intro}</div>
      </header>
      {children}
    </main>
  )
}

/** On top while a saved song is changed. It is saved already, so this only leaves. */
export const DoneOnTop = ({ onDone }: { onDone?: () => void }) =>
  onDone && (
    <button type="button" className="label" onClick={onDone}>
      <Icon name="check" /> Done
    </button>
  )

/** Always in the page, so screen readers speak a message when it appears. */
export const Problem = ({ children }: { children?: ReactNode }) => (
  <p role="alert" className="body problem">
    {children}
  </p>
)

// The first is in the public domain, and the second is our own.
const EXAMPLES = {
  chords: `  G                  C      G
I once was lost, but now am found`,
  tabs: `[Verse]
   Em                C
e|---------0-------|---------0-------|
B|-------0---0-----|-------1---1-----|
G|-----0-------0---|-----0-------0---|
D|---2-----------2-|---2-----------2-|
A|-----------------|-3---------------|
E|-0---------------|-----------------|
   Nobody    hurries  tonight`,
}

const LINK_PROBLEMS = {
  address: "That doesn't look like a link. It should start with https://.",
  unreachable: "We couldn't find a file at that link. Check it, and that it's shared with everyone.",
  long: "That file is too long to be a song.",
  page: "That's a web page, and we can only read files. Open it, copy the song, and paste it in the box below.",
}

/** For a file someone shares. It fills the box, where it can still be changed. */
function AddByLink({ onText }: { onText: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState('')
  const [state, setState] = useState<'' | 'getting' | 'done' | keyof typeof LINK_PROBLEMS>('')
  const page = state === 'page' && fileAddress(link)
  const get = async () => {
    if (state === 'getting') return
    setState('getting')
    const answer = await readLink(link)
    if ('problem' in answer) return setState(answer.problem)
    onText(answer.text)
    setState('done')
  }
  if (!open) {
    return (
      <button type="button" className="link label back" onClick={() => setOpen(true)}>
        <Icon name="link" /> Add from a link
      </button>
    )
  }
  return (
    <div className="step by-link">
      <TextField
        name="Link to a song file"
        placeholder="https://… a text or ChordPro file"
        value={link}
        problem={state && state !== 'getting' && state !== 'done' ? LINK_PROBLEMS[state] : undefined}
        onChange={(next) => {
          setState('')
          setLink(next)
        }}
        onEnter={() => void get()}
      />
      {page && (
        <a className="button label" href={page} target="_blank" rel="noopener noreferrer">
          Open the page
        </a>
      )}
      <button type="button" className="button label" disabled={state === 'getting' || !link.trim()} onClick={() => void get()}>
        Get the song
      </button>
      <p role="status" className={state === 'getting' || state === 'done' ? 'body muted' : 'visually-hidden'}>
        {state === 'getting' ? 'Getting the song…' : state === 'done' ? "Got it. It's in the box below." : ''}
      </p>
    </div>
  )
}

/** What a song looks like when it is ready to paste. */
function Example({ of }: { of: keyof typeof EXAMPLES }) {
  return (
    <figure className="example">
      <figcaption className="label">For example</figcaption>
      {/* On a very narrow phone it scrolls, also with the keyboard. */}
      <pre className="small" tabIndex={0}>
        {EXAMPLES[of].split('\n').map((line, i) => (
          // Only chord names, so they look the way they will when playing.
          <span key={i} className={/^[\sA-Gm]+$/.test(line) ? 'example-chords' : undefined}>
            {line + '\n'}
          </span>
        ))}
      </pre>
    </figure>
  )
}

/** Says that a song from an earlier visit is still here. */
function Kept({ title, onGoOn, onStartOver }: { title: string; onGoOn?: () => void; onStartOver: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <section className="publish-note" data-look="act" aria-label="Unfinished song">
      <Icon name="edit" />
      <div className="body">
        {asking ? "Delete this draft? You can't undo this." : title ? `${title} isn't finished yet` : "Your last song isn't finished yet"}
      </div>
      <div className="publish-do">
        {asking ? (
          <>
            <button type="button" className="button label" autoFocus onClick={() => setAsking(false)}>
              Keep it
            </button>
            <button type="button" className="button label" onClick={onStartOver}>
              Delete
            </button>
          </>
        ) : (
          <>
            <button type="button" className="button label" onClick={() => setAsking(true)}>
              Delete draft
            </button>
            {onGoOn && (
              <button type="button" className="button label" onClick={onGoOn}>
                Continue writing
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function PasteStep({ draft, onDraft, onNext, onGuide, kept, onStartOver }: StepProps & NextProps & {
  onGuide: () => void
  /** The song is from an earlier visit. */
  kept: boolean
  onStartOver: () => void
}) {
  const [problem, setProblem] = useState('')
  const [scratch, setScratch] = useState(Boolean(draft.built || draft.typing))
  const typing = draft.typing && 'lyrics' in draft.typing && draft.typing.card === -1 ? draft.typing : undefined
  const type = (part?: Typed) => onDraft({ ...draft, typing: part && { ...part, card: -1 } })
  // What is above the choice comes and goes with it, and must not move it away
  // from the finger.
  const choice = useRef<HTMLDivElement>(null)
  const wasAt = useRef<number>(undefined)
  useLayoutEffect(() => {
    if (wasAt.current !== undefined) scrollBy(0, choice.current!.getBoundingClientRect().top - wasAt.current)
    wasAt.current = undefined
  }, [scratch])
  const ways = (
    <div key="ways" ref={choice} className="segments" role="radiogroup" aria-label="How to add it">
      {([[false, 'Paste a song'], [true, 'Start from scratch']] as const).map(([value, name]) => (
        <label key={name} className="segment-option label">
          <input type="radio" name="way" checked={scratch === value} onChange={() => {
              wasAt.current = choice.current!.getBoundingClientRect().top
              setScratch(value)
            }} />
          {name}
        </label>
      ))}
    </div>
  )
  const page = (children: ReactNode, above?: ReactNode) => (
    <StepPage title="Add a song" intro="Paste songs from the web or add your original composition." back={() => goTo({ screen: 'home' })}>
      <div className="step">
        {kept && (
          <Kept
            title={draftTitle(draft)}
            // What was typed in the box since has to be read first.
            onGoOn={draft.rows.length && !typing && !isNewText(draft) ? onNext : undefined}
            onStartOver={() => {
              setScratch(false)
              setProblem('')
              onStartOver()
            }}
          />
        )}
        {above}
        {ways}
        {children}
      </div>
    </StepPage>
  )
  if (scratch) {
    const names = draft.built ? draft.rows.filter((row) => row.kind === 'section').map((row) => row.text) : []
    const start = (rows: Row[]) => {
      onDraft(startedWith(draft, draft.built ? addPart(draft.rows, draft.rows.length, rows) : rows))
      onNext()
    }
    return page(
      typing ? (
        <TypePart key={typing.name} value={typing} onChange={type} likely={likelyChords(draft.built ? draft.rows : [], 8)} onBack={() => type()} onAdd={start} />
      ) : (
        <div className="step">
          {names.length > 0 && (
            <>
              <p className="body muted">So far: {names.join(' → ')}</p>
              <button type="button" className="button main label" onClick={onNext}>
                Go on with your song
              </button>
            </>
          )}
          <PartNames about={names.length ? 'Or add a part at the end:' : 'Which part do you start with? First its words, then its chords.'} names={names} onName={(name) => type({ name, lyrics: '', chords: [''] })} />
        </div>
      ),
    )
  }
  return page(
      <form
        className="step"
        onSubmit={(event) => {
          event.preventDefault()
          if (!draft.text.trim()) return setProblem('Paste a song in the box first.')
          const read = readDraft(draft)
          if (draft.playWith === 'tabs' && !read.rows.some((row) => row.kind === 'tab')) {
            return setProblem(
              "We couldn't find guitar tab in that. It needs a line for each string, one below the other. For a song without tab, choose Chords.",
            )
          }
          if (!read.rows.some((row) => row.kind !== 'section')) {
            if (read.leftOutTab) return setProblem("That's guitar tab without chords. Choose Tabs above to use it.")
            return setProblem(
              read.skippedTabs
                ? "We couldn't read that guitar tab. Paste a line for each string, one below the other."
                : "We couldn't find a song in that. Paste the chords and words.",
            )
          }
          onDraft({ ...read, typing: undefined })
          onNext()
        }}
      >
        <div className="paste-links">
          <AddByLink
            onText={(text) => {
              setProblem('')
              onDraft({ ...draft, text })
            }}
          />
        </div>
        {/* Spell checking is off because some browsers send the text away for it. */}
        <textarea
          className="field sheet paste"
          aria-label="Chords and words"
          placeholder="Paste or type your lyrics and chords here"
          wrap="off"
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          value={draft.text}
          onChange={(event) => {
            setProblem('')
            onDraft({ ...draft, text: event.target.value })
          }}
        />
        <Problem>{problem}</Problem>
        <button className="button main label">Next</button>
      </form>,
      <div key="above" className="step">
        <fieldset className="theme-switch">
          <legend className="label">How will you play it?</legend>
          {([['chords', 'Chords'], ['tabs', 'Tabs']] as const).map(([playWith, name]) => (
            <label key={playWith} className="theme-option label">
              <input
                type="radio"
                name="play-with"
                checked={draft.playWith === playWith}
                onChange={() => {
                  setProblem('')
                  onDraft({ ...draft, playWith })
                }}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <p className="body muted">
          {draft.playWith === 'tabs'
            ? 'Paste the guitar tab, with a line for each string. Chords above it and words below it come along.'
            : 'Paste the words with the chords above them. You need each verse and chorus only once, as you can repeat them in the next step.'}
        </p>
        <Example of={draft.playWith} />
        <div className="paste-links">
          <GuideLink onOpen={onGuide} />
        </div>
      </div>,
  )
}

const TIMES = [2, 3, 4, 5, 6, 7, 9, 12]
const timeName = (beats: number) => `${beats}/${beats > 5 ? 8 : 4}`

function DetailsStep({ lookup, draft, onDraft, onNext, steps, onDone }: StepProps & NextProps & SharedProps & { lookup: Lookup }) {
  const [problem, setProblem] = useState(false)
  const { details } = draft
  const set = (change: Partial<Details>) => onDraft({ ...draft, details: { ...details, ...change } })
  // What is typed after a lookup stands.
  const rename = (change: Partial<Details>) => onDraft({ ...draft, typed: undefined, details: { ...details, ...change } })
  const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  // Keeps a value the pasted song came with, even an unusual one.
  const including = <T,>(list: T[], value: T) => (list.includes(value) ? list : [...list, value])
  const keys = including([...MAJOR_KEYS, ...MINOR_KEYS], details.key).filter(Boolean)
  // Changing a saved song's key can mean two things: it was wrong, or the
  // player wants to play it higher or lower. They usually mean the second.
  const { chordsKey, keepChords } = draft
  const canMove = rowsInNewKey(draft) !== undefined
  const { found } = draft
  const known = Boolean(found && (found.composer || found.bpm) && found.key === lookupKey(details.title, details.originalArtist))
  const changeKey = (key: string) => onDraft({ ...draft, keepChords: undefined, details: { ...details, key } })

  return (
    <StepPage
      steps={steps}
      top={<DoneOnTop onDone={onDone} />}
      className="with-bar in-cards"
      title="Song details"
      intro="Only the title is needed. Add the artist too, and we'll look up the rest. Only those two are sent."
    >
      <form
        className="step details"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (lookup.wait && !onDone) return
          if (details.title.trim()) {
            return (onDone ?? onNext)()
          }
          setProblem(true)
          event.currentTarget.querySelector('textarea')?.focus()
        }}
      >
        <div className="card">
        <TextField
          name="Title"
          placeholder="Song title"
          value={details.title}
          problem={problem && !details.title.trim() ? 'Give it a title, so you can find it again.' : undefined}
          onChange={(title) => set({ title })}
        />
        <TextField
          name="Originally played by"
          placeholder="Artist or band"
          icon="guitar"
          known={known}
          value={details.originalArtist}
          onChange={(originalArtist) => rename({ originalArtist })}
        />
        <p role="status" className="body muted lookup">
          {lookup.message}
          {lookup.retry && (
            <>
              {' '}
              <button type="button" className="text-button" onClick={lookup.retry}>
                {lookup.action ?? 'Try again'}
              </button>
              .
            </>
          )}
        </p>
        </div>
        <div className="card">
        <div className="link-beside-name">
          <TextField name="Composed by" placeholder="Who wrote the song" value={details.composer} onChange={(composer) => rename({ composer })} />
          {/* Not when the database told us. */}
          {details.title.trim() && details.originalArtist.trim() && (!draft.found?.composer || draft.found.composer !== details.composer) && (
            <a
              className="link label"
              aria-label="Search the web for the composer"
              href={composerSearchUrl(details.title, details.originalArtist)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="search" /> Search the web
            </a>
          )}
        </div>
        </div>
        <div className="card">
        <div className="field-pairs">
          <Choice name="Key" icon="note" value={details.key} onChange={changeKey}>
            <option value="">Not sure</option>
            {keys.map((key) => (
              <option key={key}>{key}</option>
            ))}
          </Choice>
          <Choice name="Capo" icon="capo" value={details.capo} onChange={(capo) => set({ capo: Number(capo) })}>
            {including(numbers(0, 11), details.capo).map((fret) => (
              <option key={fret} value={fret}>
                {fret ? `Fret ${fret}` : 'None'}
              </option>
            ))}
          </Choice>
          <div className="whole-row">
          <Choice name="Tuning" icon="guitar" value={details.tuning ?? ''} onChange={(tuning) => set({ tuning: isTuning(tuning) ? tuning : undefined })}>
            {[undefined, ...ALL_TUNINGS].map((tuning) => (
              <option key={tuning ?? ''} value={tuning ?? ''}>
                {tuningName(tuning)} ({tuningNotes(tuning)})
              </option>
            ))}
          </Choice>
          </div>
          <Choice
            name="Time signature"
            icon="time"
            value={details.beatsPerBar}
            onChange={(beats) =>
              onDraft({ ...draft, timeKnown: true, details: { ...details, beatsPerBar: Number(beats) } })
            }
          >
            {including(TIMES, details.beatsPerBar).map((beats) => (
              <option key={beats} value={beats}>
                {timeName(beats)}
              </option>
            ))}
          </Choice>
          <Choice
            name="Bars per line"
            icon="menu"
            value={details.barsPerLine}
            onChange={(bars) =>
              onDraft({ ...draft, barsKnown: true, details: { ...details, barsPerLine: Number(bars) } })
            }
          >
            {including(numbers(1, 8), details.barsPerLine).map((bars) => (
              <option key={bars}>{bars}</option>
            ))}
          </Choice>
        </div>
        {canMove && (
          <label className="tick body">
            <input type="checkbox" checked={!keepChords} onChange={(event) => onDraft({ ...draft, keepChords: !event.target.checked })} />
            <span>
              Move all the chords from {chordsKey} to {details.key}. Untick this if {chordsKey} was a mistake.
            </span>
          </label>
        )}
        <p className="hint body">
          <Icon name="info" /> <span>Bars per line sets how long each line stays up. Count the bars while you sing one.</span>
        </p>
        </div>
        <div className="card">
          <PictureField
            song={{ ...details, picture: draft.picture }}
            onPicture={(picture) => onDraft({ ...draft, picture })}
          />
        </div>
        <div className="bottom-bar">
          <button className="button main label" disabled={lookup.wait && !onDone}>
            {onDone ? 'Done editing' : 'Next'}
          </button>
        </div>
      </form>
    </StepPage>
  )
}

export function TextField({ name, placeholder, value, problem, icon, known, onChange, onEnter }: {
  name: string
  placeholder: string
  value: string
  problem?: string
  /** Before the words. */
  icon?: IconName | ReactElement
  /** We know this one, which a check at the end shows. */
  known?: boolean
  onChange: (value: string) => void
  /** Instead of sending the form it is in. */
  onEnter?: () => void
}) {
  return (
    <div>
      <label className="body">
        <span className="label">{name}</span>
        <span className={icon || known ? 'icon-field' : undefined}>
        {typeof icon === 'string' ? <Icon name={icon} /> : icon}
        {/* A text area only so that a long hint can wrap on a phone. */}
        <textarea
          rows={1}
          className="field body one-line"
          placeholder={placeholder}
          value={value}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, ' '))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            if (onEnter) onEnter()
            else event.currentTarget.form?.requestSubmit()
          }}
        />
        {known && <Icon name="done" />}
        </span>
      </label>
      <Problem>{problem}</Problem>
    </div>
  )
}

export function Choice({ name, icon, value, onChange, children }: {
  name: string
  icon?: IconName
  value: string | number
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className="body">
      <span className="label">{name}</span>
      <span className={icon ? 'icon-field' : undefined}>
        {icon && <Icon name={icon} />}
        <select className="field body" value={value} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
      </span>
    </label>
  )
}

// Where Slower and Faster start from when nobody has tapped yet.
const MIDDLE_BPM = 90

/** Like the marks around a clock. */
const Ticks = () => (
  <svg className="ticks" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
    {Array.from({ length: 60 }, (_, i) => (
      <path key={i} className={i % 5 ? undefined : 'long'} d={i % 5 ? 'M0-93v6' : 'M0-94v10'} transform={`rotate(${i * 6})`} />
    ))}
  </svg>
)

function TempoStep({ draft, onDraft, steps, onDone, onSave, onSaved }: StepProps & SharedProps & Pick<Props, 'onSave'> & { onSaved: (id: string) => void }) {
  const [taps, setTaps] = useState<number[]>([])
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const [help, setHelp] = useState(false)
  const { bpm } = draft
  const setBpm = (value: number) => {
    setProblem('')
    onDraft({ ...draft, bpm: Math.min(MAX_BPM, Math.max(MIN_BPM, value)) })
  }

  function tap(time: number) {
    const all = addTap(taps, time)
    setTaps(all)
    const tapped = tappedBpm(all)
    if (tapped) setBpm(tapped)
  }

  async function save() {
    if (!draft.details.title.trim()) return setProblem('Give the song a title first, under Song details.')
    if (!bpm) return setProblem('Tap the circle four times first, in time with the song.')
    if (saving) return
    setSaving(true)
    const song = toSong(draft, Math.round(bpm), `my-${crypto.randomUUID()}`)
    try {
      await onSave(song)
      // Asked for just now, so show it that way whatever was chosen for another song.
      if (draft.playWith === 'tabs') void saveTabs(true)
      onSaved(song.id)
    } catch {
      setSaving(false)
      setProblem("We couldn't save this song. Your browser may be in private mode, or out of space.")
    }
  }

  // Taps so far, until there are enough for a tempo.
  const counting = taps.length > 0 && taps.length < TAPS_NEEDED
  const big = counting ? taps.length : (bpm && Math.round(bpm)) || 'Tap'
  const beats = draft.details.beatsPerBar
  return (
    <StepPage
      title="Tap along"
      steps={steps}
      top={
        <button type="button" className="icon-button" aria-label="How tapping works" aria-expanded={help} onClick={() => setHelp(!help)}>
          <Icon name="info" />
        </button>
      }
      intro={
        <>
          <p>Four taps or more, at the speed you play.</p>
          {help && (
            <p className="hint">
              <Icon name="info" />
              <span>
                Play or hum the song, and tap the circle on every beat, as you would tap your foot. More taps make it more exact. Slower and Faster
                change it by {BPM_STEP}.
              </span>
            </p>
          )}
          {bpm && bpm === draft.found?.bpm && <p>We found this tempo for you. Tap along to check it.</p>}
          {beats > 5 && <p>{`Tap all ${beats} beats of each bar.`}</p>}
        </>
      }
    >
      <div className="step tempo">
        <div className="tap-area">
        <button
          type="button"
          className="tap-circle"
          // On touch, not on release, so the timing is right.
          onPointerDown={(event) => event.button === 0 && tap(event.timeStamp)}
          onClick={(event) => event.detail === 0 && tap(event.timeStamp)}
        >
          <Ticks />
          <span className="tap-here small">
            <Icon name="tap" /> {counting ? 'Keep going' : 'Tap here'}
          </span>
          <span className="display">{big}</span>
          <span className="label">
            {counting ? `of ${TAPS_NEEDED} taps` : bpm ? 'beats per minute' : 'in time with the song'}
          </span>
        </button>
        <span className="tap-count small muted" aria-hidden="true">
          <span>
            {Array.from({ length: TAPS_NEEDED }, (_, i) => (
              <span key={i} className={i < taps.length ? 'on' : undefined} />
            ))}
          </span>
          {taps.length === 1 ? '1 tap' : `${taps.length} taps`}
        </span>
        </div>
        <p role="status" className="visually-hidden">
          {bpm && !counting ? `${Math.round(bpm)} BPM` : ''}
        </p>
        <SlowerFaster
          onSlower={() => setBpm((bpm ?? MIDDLE_BPM) - BPM_STEP)}
          onFaster={() => setBpm((bpm ?? MIDDLE_BPM) + BPM_STEP)}
        />
        <TempoCheck
          title={draft.details.title}
          artist={draft.details.originalArtist}
          bpm={bpm}
          onUse={(next) => {
            setTaps([])
            setBpm(next)
          }}
        />
        <Problem>{problem}</Problem>
        <button type="button" className={onDone ? 'button main label' : 'button label'} onClick={onDone ?? (() => void save())}>
          {onDone ? 'Done editing' : 'Use this tempo'}
        </button>
      </div>
    </StepPage>
  )
}
