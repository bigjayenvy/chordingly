import logoOnDark from '../../brand/logos/logo-on-dark.svg'
import logoOnLight from '../../brand/logos/logo-on-light.svg'
import { hasAccounts, useAccount } from '../account/useAccount'
import { useGroup } from '../group/useGroup'
import { searchSongs, webSearchUrl } from '../songs/search'
import { songCount, type SetList } from '../songs/sets'
import { listed, type Listed } from '../published/protocol'
import type { Song } from '../songs/types'
import type { Theme } from '../theme/theme'
import { LegalLinks } from './Legal'
import { SongList } from './SongList'
import { ThemeSwitch } from './ThemeSwitch'
import { peopleFollowing } from './Together'
import { address } from './useRoute'
import { useScreen } from './useScreen'

/** How many songs by players Home shows. */
const NEWEST = 5

type Props = {
  songs: Song[]
  library: Song[]
  recent: Song[]
  demo: Song
  /** Songs by other players, newest first. */
  published: Listed[]
  sets: SetList[]
  query: string
  onQuery: (query: string) => void
  onDemo: () => void
  theme: Theme
  onTheme: (theme: Theme) => void
}

export function Home({ songs, library, recent, demo, published, sets, query, onQuery, onDemo, theme, onTheme }: Props) {
  useScreen()
  const searching = query.trim() !== ''
  const found = searchSongs([...songs.map(listed), ...published.filter((p) => !songs.some((s) => s.id === p.id))], query)

  return (
    <main className="page home">
      {/* While searching, the results get the room above the keyboard. */}
      <header className={searching ? 'visually-hidden' : undefined}>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">Play chords accordingly</p>
      </header>

      <form
        role="search"
        onSubmit={(event) => {
          // Results are already showing. Put the phone's keyboard away.
          event.preventDefault()
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        }}
      >
        <input
          type="search"
          className="search body"
          placeholder="Search a song"
          aria-label="Search a song"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </form>

      {searching && found.length > 0 && <SongList name="Songs found" songs={found} />}
      {searching && found.length === 0 && (
        <section role="status">
          <h2 className="heading">Not in your songs yet</h2>
          <p className="body muted">Find the chords on the web, copy them, then come back and add them here.</p>
        </section>
      )}

      <div className="actions">
        <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
          Add a Song
        </a>
        <p className="small muted">
          <i>*Paste songs from the web or add your original composition</i>
        </p>
        {!searching && (
          <a className="link label" href={address({ screen: 'play', id: demo.id })} onClick={onDemo}>
            Try the demo
          </a>
        )}
        {searching && found.length === 0 && (
          <a className="button label" href={webSearchUrl(query)} target="_blank" rel="noopener noreferrer">
            Search the web
          </a>
        )}
      </div>

      {!searching && (
        <>
          <Sharing />
          {recent.length > 0 && <SongList name="Recent" songs={recent.map(listed)} />}
          {sets.length > 0 && <SetLists sets={sets} />}
          <SongList name="Ready to play" songs={library.map(listed)} />
          {published.length > 0 && (
            <SongList
              name="Songs by players"
              songs={published.slice(0, NEWEST)}
              more={published.length > NEWEST ? { href: address({ screen: 'players' }), text: 'See all songs by players' } : undefined}
            />
          )}
          {sets.length === 0 && <SetLists sets={sets} />}
          {hasAccounts && <AccountLink />}
          <ThemeSwitch theme={theme} onChange={onTheme} />
          {/* GetSongBPM asks for this link in return for its data. */}
          <p className="small muted credits">
            Song details come from <a href="https://musicbrainz.org">MusicBrainz</a>,{' '}
            <a href="https://acousticbrainz.org">AcousticBrainz</a> and <a href="https://getsongbpm.com">GetSongBPM</a>.
          </p>
          <LegalLinks />
        </>
      )}
    </main>
  )
}

function AccountLink() {
  const { state, problem, toReview } = useAccount()
  return (
    <section aria-label="Your account">
      <h2 className="heading">Your account</h2>
      <p className="body muted">
        {state === 'out' || state === 'loading'
          ? 'Keep your songs and sets the same on every device.'
          : state === 'on'
            ? problem || 'Your songs and sets sync by themselves.'
            : "Sync isn't on yet on this device."}
      </p>
      <a className="link label back" href={address({ screen: 'account' })}>
        {state === 'out' ? 'Sync your songs' : 'See your account'}
      </a>
      {Boolean(toReview) && (
        <a className="link label back" href={address({ screen: 'review' })}>
          Songs to approve: {toReview}
        </a>
      )}
    </section>
  )
}

/** Shows only while the player leads a group. */
function Sharing() {
  const { session, stop } = useGroup()
  if (!session) return null
  return (
    <section aria-label="Playing together">
      <h2 className="heading">Playing together</h2>
      <p className="body muted">{peopleFollowing(session.followers)}. Choose a song to play it for everyone.</p>
      <button className="link label back" onClick={stop}>
        Stop sharing
      </button>
    </section>
  )
}

/** Below the songs until there is one, so a first visit starts with a song. */
function SetLists({ sets }: { sets: SetList[] }) {
  return (
    <section aria-label="Set-lists">
      <h2 className="heading">Set-lists</h2>
      {sets.length > 0 && (
        <ul className="songs">
          {sets.map((set) => (
            <li key={set.id}>
              <a className="song" href={address({ screen: 'set', setId: set.id, step: 'list' })}>
                <span className="label">{set.name}</span>
                <span className="small muted song-credit">{songCount(set.songs.length)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a className="link label back" href={address({ screen: 'new-set' })}>
        Make a set-list
      </a>
    </section>
  )
}
