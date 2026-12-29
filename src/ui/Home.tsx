import { useState } from 'react'
import logoOnDark from '../../brand/logos/logo-on-dark.svg'
import logoOnLight from '../../brand/logos/logo-on-light.svg'
import { useAccount } from '../account/useAccount'
import { useGroup } from '../group/useGroup'
import { listed, type Listed } from '../published/protocol'
import type { Played } from '../player/preferences'
import { chordNamesOf } from '../songs/search'
import type { Song } from '../songs/types'
import type { Theme } from '../theme/theme'
import { Icon } from './Icon'
import { LegalLinks } from './Legal'
import { SearchSongs } from './SearchSongs'
import { SongCards, type Stars } from './SongCards'
import { peopleFollowing } from './Together'
import { PlanReminder } from './Subscribe'
import { TopBar } from './TopBar'
import { address } from './useRoute'
import { useScreen } from './useScreen'

/** How many songs by players are suggested before anything is typed. */
const NEWEST = 3

type Props = {
  songs: Song[]
  library: Song[]
  recent: Song[]
  played: Played[]
  stars: Stars
  /** How many set-lists there are. */
  sets: number
  demo: Song
  /** Songs by other players, newest first. */
  published: Listed[]
  query: string
  onQuery: (query: string) => void
  /** A song is started from here, not only looked at. */
  onPlay: (id: string) => void
  theme: Theme
  onTheme: (theme: Theme) => void
}

export function Home({ songs, library, recent, demo, published, query, onQuery, onPlay, played, stars, sets, theme, onTheme }: Props) {
  useScreen()
  const [searching, setSearching] = useState(false)
  return (
    <main className={searching ? 'page home searching' : 'page home'}>
      <TopBar at="home" sets={sets} theme={theme} onTheme={onTheme} />
      <header>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">Play chords accordingly</p>
      </header>

      <SearchSongs
        songs={[...songs.map((s) => ({ ...listed(s), chordNames: chordNamesOf(s) })), ...published.filter((p) => !songs.some((s) => s.id === p.id))]}
        suggested={[...library.map(listed), ...published.slice(0, NEWEST)]}
        morePlayers={published.length > NEWEST}
        query={query}
        onQuery={onQuery}
        onOpen={setSearching}
      />

      <div className="actions">
        <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
          <Icon name="plus" /> Add a Song
        </a>
        <p className="small muted">
          <i>*Paste songs from the web or add your original composition</i>
        </p>
        <a className="link label demo" href={address({ screen: 'play', id: demo.id })} onClick={() => onPlay(demo.id)}>
          <span>Try the demo</span> <Icon name="playLine" />
        </a>
      </div>

      <PlanReminder />
      <Sharing />
      <ToReview />
      {recent.length > 0 && (
        <section className="part" aria-label="Recent">
          <div className="part-head">
            <h2 className="heading">Recent</h2>
            <a className="label muted" href={address({ screen: 'songs', list: 'recent' })}>
              View all
            </a>
          </div>
          <SongCards songs={recent} played={played} stars={stars} onPlay={onPlay} />
        </section>
      )}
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
