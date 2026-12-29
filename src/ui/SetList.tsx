import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { keyChoices } from '../chords/names'
import type { Shared } from '../group/protocol'
import { canPlayTogether, canShare, songRef, useGroup } from '../group/useGroup'
import { BPM_STEP, MAX_BPM, MIN_BPM } from '../player/transport'
import { useWakeLock } from '../player/useWakeLock'
import {
  clockTime,
  describe,
  moveSong,
  setLength,
  songCount,
  type ReadySong,
  type SetList,
  type SetSong,
} from '../songs/sets'
import type { Song } from '../songs/types'
import { Choice, Problem, StepPage, TextField } from './AddSong'
import { PEDAL_KEYS } from './Player'
import { FREE_SETS } from '../premium/limits'
import { PartOfPremium } from './Premium'
import { useDragOrder } from './useDragOrder'
import { address, goTo, replaceWith } from './useRoute'
import { useScreen } from './useScreen'
import type { Sets } from './useSets'

const CANT_SAVE = "We couldn't save this set. Your browser may be in private mode, or out of space."

function NameForm({ button, main, name: old = '', onDone }: { button: string; main?: boolean; name?: string; onDone: (name: string) => Promise<void> }) {
  const [name, setName] = useState(old)
  const [problem, setProblem] = useState('')
  const busy = useRef(false)
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!name.trim()) return setProblem('Give the set a name, so you can find it again.')
        if (busy.current) return
        busy.current = true
        onDone(name.trim())
          .catch(() => setProblem(CANT_SAVE))
          .finally(() => {
            busy.current = false
          })
      }}
    >
      <TextField
        name="Name of the set"
        placeholder="Friday at the beach"
        value={name}
        problem={problem}
        onChange={(next) => {
          setProblem('')
          setName(next)
        }}
      />
      <button className={main ? 'button main label' : 'button label'}>{button}</button>
    </form>
  )
}

/** Making another set. The first is free, and sets made before are kept. */
function AnotherSet({ sets, children }: { sets: Sets; children: ReactNode }) {
  if (sets.all.length < FREE_SETS) return children
  return <PartOfPremium why="Your first set-list is free, and you keep every set you have. Premium lets you make more.">{children}</PartOfPremium>
}

export function NewSet({ sets }: { sets: Sets }) {
  return (
    <StepPage title="New set-list" intro="Put the songs for a night in order, and play them one after another.">
      <AnotherSet sets={sets}>
        <NameForm
          main
          button="Make the set"
          onDone={async (name) => replaceWith({ screen: 'set', setId: (await sets.create(name)).id, step: 'list' })}
        />
      </AnotherSet>
    </StepPage>
  )
}

/** Puts one song in a set, from its own page. */
export function AddToSet({ sets, song }: { sets: Sets; song: Song }) {
  const add = (set: SetList) => {
    sets.change(set.id, (old) => withSong(old, song.id))
    replaceWith({ screen: 'set', setId: set.id, step: 'list' })
  }
  return (
    <StepPage title="Add to set" intro={`Choose a set for ${song.title}, or make a new one.`}>
      {sets.all.length > 0 && (
        <ul className="songs">
          {sets.all.map((set) => (
            <li key={set.id}>
              <button type="button" className="song" onClick={() => add(set)}>
                <span className="label">{set.name}</span>
                <span className="small muted song-credit">
                  {has(set, song.id) ? 'Already in this set' : songCount(set.songs.length)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <AnotherSet sets={sets}>
        <NameForm
          button="Make a new set"
          onDone={async (name) => {
            const set = await sets.create(name, [{ songId: song.id }])
            replaceWith({ screen: 'set', setId: set.id, step: 'list' })
          }}
        />
      </AnotherSet>
    </StepPage>
  )
}

/** By id, as a set can hold songs that aren't on this device yet. */
function moveInSet(set: SetList, song: ReadySong, to: ReadySong): SetList {
  const place = (item: ReadySong) => set.songs.findIndex((s) => s.songId === item.song.id)
  return { ...set, songs: moveSong(set.songs, place(song), place(to)) }
}

const has = (set: SetList, songId: string) => set.songs.some((s) => s.songId === songId)
const withSong = (set: SetList, songId: string): SetList =>
  has(set, songId) ? set : { ...set, songs: [...set.songs, { songId }] }

/** Puts several songs in a set. */
export function PickSongs({ sets, set, songs }: { sets: Sets; set: SetList; songs: Song[] }) {
  return (
    <StepPage title="Add songs" intro={`Tap the songs to add to ${set.name}.`}>
      <Problem>{sets.problem}</Problem>
      <ul className="songs">
        {songs.map((song) => {
          const added = has(set, song.id)
          return (
            <li key={song.id}>
              <button
                type="button"
                className="song"
                aria-disabled={added}
                onClick={() => sets.change(set.id, (old) => withSong(old, song.id))}
              >
                <span className="label">{song.title}</span>
                <span className="small muted song-credit">{song.originalArtist ?? song.composer}</span>
                <span className="label muted song-chords">{added ? 'Added' : 'Add'}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="button main label" onClick={() => history.back()}>
        Done
      </button>
    </StepPage>
  )
}

type SetProps = { sets: Sets; set: SetList; ready: ReadySong[] }

export function SetPage({ sets, set, ready, onStart }: SetProps & { onStart: () => void }) {
  useScreen('Set-list')
  const [asking, setAsking] = useState<'' | 'name' | 'delete'>('')
  const [failed, setFailed] = useState(false)
  const [told, setTold] = useState('')

  function move(from: number, to: number) {
    const song = ready[from]
    const other = ready[to]
    if (!song || !other) return
    sets.change(set.id, (old) => moveInSet(old, song, other))
    setTold(`${song.song.title} is now number ${to + 1}.`)
  }
  const drag = useDragOrder(move)

  function onKey(event: KeyboardEvent, index: number) {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    move(index, index + by)
  }

  return (
    <main className="page ready">
      <button className="link label back" onClick={() => goTo({ screen: 'home' })}>
        Back
      </button>
      <header>
        <h1 className="title">{set.name}</h1>
        <p className="body muted">{ready.length ? setLength(ready) : 'No songs yet. Add the first one.'}</p>
      </header>
      <Problem>{sets.problem}</Problem>
      {ready.length > 0 && (
        <ul className="songs set-songs">
          {ready.map((item, i) => (
            <li key={item.song.id} className="song">
              <span className="heading" aria-hidden="true">
                {i + 1}
              </span>
              <a href={address({ screen: 'set', setId: set.id, step: 'song', songId: item.song.id })}>
                <span className="label">{item.song.title}</span>
                <span className="small muted">{describe(item)}</span>
              </a>
              <span className="small">{clockTime(item.seconds)}</span>
              {ready.length > 1 && (
                <button
                  className="move small"
                  aria-label={`Move ${item.song.title}. Use the up and down arrow keys, or drag.`}
                  onPointerDown={(event) => drag(event, i)}
                  onKeyDown={(event) => onKey(event, i)}
                >
                  Move
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="visually-hidden">
        {told}
      </p>
      {ready.length > 0 && (
        <button className="button main label" onClick={onStart}>
          Start set
        </button>
      )}
      {canPlayTogether && ready.length > 0 && (
        <a className="button label" href={address({ screen: 'set', setId: set.id, step: 'together' })}>
          Play together
        </a>
      )}
      <a
        className={ready.length ? 'button label' : 'button main label'}
        href={address({ screen: 'set', setId: set.id, step: 'songs' })}
      >
        Add songs
      </a>
      {asking === '' && (
        <div className="controls-links">
          <button className="link label" onClick={() => setAsking('name')}>
            Rename
          </button>
          <button className="link label" onClick={() => setAsking('delete')}>
            Delete set
          </button>
        </div>
      )}
      {asking === 'name' && (
        <NameForm
          button="Save name"
          name={set.name}
          onDone={async (name) => {
            sets.change(set.id, (old) => ({ ...old, name }))
            setAsking('')
          }}
        />
      )}
      {asking === 'delete' && (
        <div className="step" role="group" aria-labelledby="delete-question">
          <p className="body" id="delete-question">
            Delete this set? Your songs stay, but its notes and changes go. You can't undo this.
          </p>
          <div className="controls-main">
            <button className="button label" autoFocus onClick={() => setAsking('')}>
              Keep it
            </button>
            <button
              className="button label"
              onClick={() => {
                sets.remove(set.id).then(
                  () => replaceWith({ screen: 'home' }),
                  () => setFailed(true),
                )
              }}
            >
              Delete
            </button>
          </div>
          <Problem>{failed && "We couldn't delete this set. Close the app, open it and try again."}</Problem>
        </div>
      )}
    </main>
  )
}

/** One song's key, capo, tempo and note, for this set only. */
export function SetSongPage({ sets, set, ready, index }: SetProps & { index: number }) {
  const { song, key, bpm, note } = ready[index]!
  const change = (by: Partial<SetSong>) =>
    sets.change(set.id, (old) => ({
      ...old,
      songs: old.songs.map((s) => (s.songId === song.id ? { ...s, ...by } : s)),
    }))
  const setBpm = (next: number) => change({ bpm: Math.min(MAX_BPM, Math.max(MIN_BPM, next)) })
  const move = (to: number) => {
    const other = ready[to]
    if (other) sets.change(set.id, (old) => moveInSet(old, ready[index]!, other))
  }
  const keys = keyChoices(song.key)

  return (
    <StepPage title={song.title} screen="Song in a set" intro={`Changes here are only for ${set.name}.`}>
      <Problem>{sets.problem}</Problem>
      <div className="field-pairs">
        {keys.length > 0 && (
          <Choice name="Key" value={key ?? ''} onChange={(next) => change({ key: next })}>
            {keys.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Choice>
        )}
        <Choice name="Capo" value={song.capo} onChange={(next) => change({ capo: Number(next) })}>
          {Array.from({ length: Math.max(12, song.capo + 1) }, (_, fret) => (
            <option key={fret} value={fret}>
              {fret ? `Fret ${fret}` : 'None'}
            </option>
          ))}
        </Choice>
      </div>
      <div role="group" aria-label="Tempo">
        <p className="label" role="status">
          {Math.round(bpm)} BPM
        </p>
        <div className="controls-main">
          <button type="button" className="button label" onClick={() => setBpm(bpm - BPM_STEP)}>
            Slower
          </button>
          <button type="button" className="button label" onClick={() => setBpm(bpm + BPM_STEP)}>
            Faster
          </button>
        </div>
      </div>
      <label className="body">
        <span className="label">Your note</span>
        <textarea
          className="field body"
          rows={3}
          placeholder="Mia starts alone. Come in on the chorus."
          // Some browsers send text away to check its spelling.
          spellCheck={false}
          value={note}
          onChange={(event) => change({ note: event.target.value })}
        />
      </label>
      {ready.length > 1 && (
        <div role="group" aria-label="Place in the set">
          <p className="label" role="status">
            Number {index + 1} of {ready.length}
          </p>
          <div className="controls-main">
            <button type="button" className="button label" aria-disabled={index === 0} onClick={() => move(index - 1)}>
              Earlier
            </button>
            <button
              type="button"
              className="button label"
              aria-disabled={index === ready.length - 1}
              onClick={() => move(index + 1)}
            >
              Later
            </button>
          </div>
        </div>
      )}
      <div className="controls-links">
        <button
          type="button"
          className="link label"
          onClick={() => {
            replaceWith({ screen: 'set', setId: set.id, step: 'list' })
            sets.change(set.id, (old) => ({ ...old, songs: old.songs.filter((s) => s.songId !== song.id) }))
          }}
        >
          Take out of this set
        </button>
      </div>
    </StepPage>
  )
}

/** A calm screen between songs. A pedal or one large button starts the next. */
export function NextUp({ set, ready, index, onPlay, onLeave }: Omit<SetProps, 'sets'> & {
  index: number
  onPlay: () => void
  onLeave: () => void
}) {
  useScreen('Next up')
  // Nobody touches the phone between songs either.
  useWakeLock(true)
  const next = ready[index]
  const { share } = useGroup()
  const told = JSON.stringify(
    !next
      ? { stage: 'end' }
      : canShare(next.song)
        ? { stage: 'next', ...songRef(next.song, next.key, next.bpm) }
        : { stage: 'private' },
  )
  useEffect(() => share(JSON.parse(told) as Shared), [told, share])
  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !next) return
    const onControl = event.target instanceof HTMLButtonElement
    if (!PEDAL_KEYS.includes(event.key) && (event.key !== ' ' || onControl)) return
    event.preventDefault()
    onPlay()
  })
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  return (
    <main className="page next-up">
      <p className="label muted">
        {set.name}, {index} of {ready.length} done
      </p>
      <div className="next-up-song">
        {next ? (
          <>
            <p className="body muted">Next up</p>
            <h1 className="title">{next.song.title}</h1>
            <p className="body muted">{describe(next)}</p>
            {next.note.trim() && (
              <div className="your-note">
                <h2 className="label">Your note</h2>
                <p className="body">{next.note}</p>
              </div>
            )}
          </>
        ) : (
          <h1 className="title">That's the set. Nice one.</h1>
        )}
      </div>
      <div className="step">
        {next && (
          <button className="button main label" onClick={onPlay}>
            Play
          </button>
        )}
        <button className="button label" onClick={onLeave}>
          See the whole set
        </button>
      </div>
    </main>
  )
}
