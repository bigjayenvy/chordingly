import logoOnDark from '../../brand/logos/logo-on-dark.svg'
import logoOnLight from '../../brand/logos/logo-on-light.svg'
import { useAccount } from '../account/useAccount'
import { useGroup } from '../group/useGroup'
import { listed, type Listed } from '../published/protocol'
import type { Song } from '../songs/types'
import type { Theme } from '../theme/theme'
import { LegalLinks } from './Legal'
import { SearchSongs } from './SearchSongs'
import { SongList } from './SongList'
import { peopleFollowing } from './Together'
import { TopBar } from './TopBar'
import { address } from './useRoute'
import { useScreen } from './useScreen'

/** How many songs by players are suggested before anything is typed. */
const NEWEST = 3

type Props = {
  songs: Song[]
  library: Song[]
  recent: Song[]
  demo: Song
  /** Songs by other players, newest first. */
  published: Listed[]
  query: string
  onQuery: (query: string) => void
  onDemo: () => void
  theme: Theme
  onTheme: (theme: Theme) => void
}

export function Home({ songs, library, recent, demo, published, query, onQuery, onDemo, theme, onTheme }: Props) {
  useScreen()
  return (
    <main className="page home">
      <TopBar at="home" theme={theme} onTheme={onTheme} />
      <header>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">Play chords accordingly</p>
      </header>

      <SearchSongs
        songs={[...songs.map(listed), ...published.filter((p) => !songs.some((s) => s.id === p.id))]}
        suggested={[...library.map(listed), ...published.slice(0, NEWEST)]}
        morePlayers={published.length > NEWEST}
        query={query}
        onQuery={onQuery}
      />

      <div className="actions">
        <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
          Add a Song
        </a>
        <p className="small muted">
          <i>*Paste songs from the web or add your original composition</i>
        </p>
        <a className="link label" href={address({ screen: 'play', id: demo.id })} onClick={onDemo}>
          Try the demo
        </a>
      </div>

      <Sharing />
      <ToReview />
      {recent.length > 0 && <SongList name="Recent" songs={recent.map(listed)} />}
      <footer className="small muted credits">
        {/* GetSongBPM asks for this link in return for its data. */}
        <p>
          Song details come from <a href="https://musicbrainz.org">MusicBrainz</a>,{' '}
          <a href="https://acousticbrainz.org">AcousticBrainz</a> and <a href="https://getsongbpm.com">GetSongBPM</a>.
        </p>
        <LegalLinks />
      </footer>
    </main>
  )
}

/** Only for those who approve songs, when there are any. */
function ToReview() {
  const { toReview } = useAccount()
  if (!toReview) return null
  return (
    <a className="link label" href={address({ screen: 'review' })}>
      Songs to approve: {toReview}
    </a>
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
