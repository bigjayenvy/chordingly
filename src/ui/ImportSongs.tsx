import { useEffect, useId, useRef, useState } from 'react'
import { readFiles, readSongs, type Imported, type Source } from '../songs/importSongs'
import type { Song } from '../songs/types'
import { Problem, StepPage } from './AddSong'
import { Icon } from './Icon'
import { Tick } from './Publish'
import { some } from './SongFile'
import { SongWords } from './SongWords'
import { address } from './useRoute'

const EXAMPLE = `Title: Paper Boats
Artist: The Lanterns
Tempo: 84

[Verse]
[G]Lanterns on the [D]water

Title: Small Fires
…`

type Props = {
  /** The player's own songs, to tell which ones are here already. */
  here: Song[]
  /** Throws when one can't be stored. */
  onAdd: (song: Song) => Promise<void>
}

type Found = { songs: Imported[]; unread: string[]; /** Without chords. */ empty: string[] }

const names = (all: string[]) => `${all.slice(0, 10).join(', ')}${all.length > 10 ? ` and ${all.length - 10} more` : ''}`

/** Many songs at once, from files or one long text. Nothing leaves the device. */
export function ImportSongs({ here, onAdd }: Props) {
  const [found, setFound] = useState<Found>()
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<Song[]>()
  const [problem, setProblem] = useState('')
  const [text, setText] = useState('')
  const id = useId()
  const top = useRef<HTMLParagraphElement>(null)
  // The list takes the place of the form, so say so to whoever can't see it.
  useEffect(() => {
    scrollTo(0, 0)
    top.current?.focus({ preventScroll: true })
  }, [found, added])

  function show(sources: Source[], unread: string[]) {
    const { songs, empty } = readSongs(sources, here)
    if (!songs.length) {
      return setProblem(
        unread.length
          ? "We can't read those files. Word and PDF files don't work here. In Google Docs choose File, Download, Plain text. In Notion choose Export, Markdown."
          : "We couldn't find songs with chords in that.",
      )
    }
    setProblem('')
    // What is here already stays as it is, unless the player wants it twice.
    setOff(new Set(songs.filter(({ known }) => known).map(({ song }) => song.id)))
    setFound({ songs, unread, empty })
  }

  async function open(files: File[]) {
    if (!files.length) return
    const { sources, unread } = await readFiles(files)
    show(sources, unread)
  }

  async function add(songs: Song[]) {
    if (adding) return
    setAdding(true)
    const done: Song[] = []
    try {
      for (const song of songs) {
        await onAdd(song)
        done.push(song)
      }
      setAdded(done)
    } catch {
      // Those that are in stay in, so trying again must not add them twice.
      setFound((now) => now && { ...now, songs: now.songs.filter(({ song }) => !done.includes(song)) })
      setProblem(`${done.length ? `We added ${some(done.length, 'song')}, but not the rest.` : "We couldn't save these songs."} Your browser may be in private mode, or out of space.`)
    }
    setAdding(false)
  }

  if (added) {
    const without = added.filter((song) => song.noTempo).length
    return (
      <StepPage title="Import songs" intro={<p ref={top} tabIndex={-1}>{`Added ${some(added.length, 'song')}.`}</p>}>
        <div className="step">
          {without > 0 && (
            <p className="body muted">
              {without === 1 ? 'One song has' : `${without} songs have`} no tempo yet. Open one and tap Set the tempo before you play it.
            </p>
          )}
          <a className="button main label" href={address({ screen: 'songs', list: 'own' })}>
            See your songs
          </a>
        </div>
      </StepPage>
    )
  }

  if (found) {
    const wanted = found.songs.filter(({ song }) => !off.has(song.id)).map(({ song }) => song)
    return (
      <StepPage
        className="with-bar"
        title="Import songs"
        intro={<p ref={top} tabIndex={-1}>{`We found ${some(found.songs.length, 'song')}. Untick what you don't want.`}</p>}
        back={() => {
          setFound(undefined)
          setProblem('')
        }}
      >
        <ul className="import-list">
          {found.songs.map(({ song, chords, unclear, known }) => (
            <li key={song.id} className="panel">
              <Tick
                on={!off.has(song.id)}
                onChange={(on) => {
                  const next = new Set(off)
                  if (on) next.delete(song.id)
                  else next.add(song.id)
                  setOff(next)
                }}
              >
                <b className="label">{song.title}</b>
                <span className="small muted">
                  {[song.originalArtist, some(chords, 'chord'), song.noTempo ? 'no tempo yet' : `${song.bpm} BPM`].filter(Boolean).join(' · ')}
                </span>
                {known && <span className="small import-note">You have this one already</span>}
                {unclear > 0 && <span className="small import-note">{some(unclear, 'chord')} to check</span>}
              </Tick>
              <details>
                <summary className="small link">
                  See the chords<span className="visually-hidden"> of {song.title}</span>
                </summary>
                <div className="import-words sheet">
                  <SongWords song={song} heading="h2" />
                </div>
              </details>
            </li>
          ))}
        </ul>
        {found.empty.length > 0 && <p className="body muted">Without chords, so left out: {names(found.empty)}.</p>}
        {found.unread.length > 0 && <p className="body muted">We couldn't read: {names(found.unread)}. Word and PDF files don't work here.</p>}
        <p className="small muted">Is a chord above the wrong word? Add the song, then move the chord with Edit.</p>
        <div className="bottom-bar">
          <Problem>{problem}</Problem>
          <button type="button" className="button main label" disabled={!wanted.length} aria-disabled={adding} onClick={() => void add(wanted)}>
            {adding ? 'Adding…' : wanted.length ? `Add ${some(wanted.length, 'song')}` : 'Choose a song'}
          </button>
        </div>
      </StepPage>
    )
  }

  return (
    <StepPage title="Import songs" intro="Bring in many songs at once. They are read on your device, like any song you add.">
      <div className="step">
        <label className="button main label file">
          <Icon name="download" /> Choose files
          {/* Any file, as phones don't know all the kinds. Those we can't read are named. */}
          <input
            type="file"
            multiple
            onChange={(event) => {
              void open([...(event.target.files ?? [])])
              event.target.value = ''
            }}
          />
        </label>
        <p className="body muted">Text, Markdown or ChordPro files, or the zip that Notion gives you.</p>
        <div>
          <label className="label" htmlFor={id}>
            Or paste all your songs
          </label>
          <textarea
            id={id}
            className="field sheet paste"
            placeholder="Put Title: and the name above each song"
            wrap="off"
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            value={text}
            onChange={(event) => {
              setProblem('')
              setText(event.target.value)
            }}
          />
        </div>
        <Problem>{problem}</Problem>
        <button
          type="button"
          className="button label"
          onClick={() => (text.trim() ? show([{ name: '', text }], []) : setProblem('Choose files, or paste your songs in the box first.'))}
        >
          Find the songs
        </button>
        <section className="panel step">
          <h2 className="heading">How to get your songs out</h2>
          <p className="body">
            <b>Google Docs:</b> on a computer, choose File, Download, Plain text. On a phone, select everything, copy it and paste it above.
          </p>
          <p className="body">
            <b>Notion:</b> on a computer, choose Export and Markdown for the page that holds your songs, with its subpages. Each song on a page of its own works best.
          </p>
          <figure className="example">
            <figcaption className="label">Many songs in one document</figcaption>
            <pre className="small" tabIndex={0}>
              {EXAMPLE}
            </pre>
          </figure>
          <p className="body muted">Chords in the words, such as [G], always land in the right place. Chords on a line above can move a little, as letters in a document aren't equally wide.</p>
        </section>
      </div>
    </StepPage>
  )
}
