import { useEffect, useState } from 'react'
import logoOnDark from '../../brand/logos/logo-on-dark.svg'
import logoOnLight from '../../brand/logos/logo-on-light.svg'
import { useAccount } from '../account/useAccount'
import { useGroup } from '../group/useGroup'
import { loadPlays } from '../player/preferences'
import { isPublished } from '../published/api'
import { listed, type Listed } from '../published/protocol'
import { GETSONGBPM_KEY } from '../songs/lookup'
import { chordNamesOf } from '../songs/search'
import type { Song } from '../songs/types'
import type { Theme } from '../theme/theme'
import { Icon } from './Icon'
import { LegalLinks } from './Legal'
import { SearchSongs } from './SearchSongs'
import { peopleFollowing } from './Together'
import { ChargeNotice, MoreForYou, PlanReminder } from './Subscribe'
import { NavBar, ThemeButton } from './NavBar'
import { address, type AddStep } from './useRoute'
import { useScreen } from './useScreen'

type Props = {
  songs: Song[]
  /** How often everyone played a published song. */
  everyonesPlays: (id: string) => number | undefined
  /** How many set-lists there are. */
  sets: number
  /** A song that was being added. */
  unfinished?: { title: string; step: AddStep }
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

export function Home({ songs, everyonesPlays, demo, published, query, onQuery, onPlay, sets, unfinished, theme, onTheme }: Props) {
  useScreen()
  const [searching, setSearching] = useState(false)
  const [myPlays, setMyPlays] = useState<Record<string, number>>({})
  useEffect(() => void loadPlays().then(setMyPlays), [])
  return (
    <main className={searching ? 'page home with-nav searching' : 'page home with-nav'}>
      <header>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">You play, we scroll accordingly</p>
      </header>

      <SearchSongs
        songs={[...songs.map((s) => ({
          ...listed(s),
          picture: s.picture,
          pictureMark: s.pictureMark,
          plays: everyonesPlays(s.id),
          // Songs that only this device counts.
          myPlays: isPublished(s.id) ? undefined : myPlays[s.id],
          chordNames: chordNamesOf(s),
        })), ...published.filter((p) => !songs.some((s) => s.id === p.id))]}
        query={query}
        onQuery={onQuery}
        onOpen={setSearching}
      />
      {/* It stands on top, but a keyboard comes to the search first. */}
      <ThemeButton theme={theme} onTheme={onTheme} />

      <div className="actions">
        <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
          <Icon name="plus" /> Add a Song
        </a>
        {unfinished && (
          <a className="button label go-on" href={address({ screen: 'add', step: unfinished.step })}>
            <Icon name="edit" /> <span>Continue writing {unfinished.title || 'your song'}</span>
          </a>
        )}
        <p className="small muted" hidden={Boolean(unfinished)}>
          <i>*Paste songs from the web or add your original composition</i>
        </p>
        <a className="link label demo" href={address({ screen: 'play', id: demo.id })} onClick={() => onPlay(demo.id)}>
          <span>Try the demo</span> <Icon name="playLine" />
        </a>
      </div>

      <ChargeNotice />
      <PlanReminder />
      <Sharing />
      <ToReview />
      <MoreForYou />
      <footer className="small muted credits">
        <LegalLinks />
        <p>
          Song details: <a href="https://musicbrainz.org">MusicBrainz</a> · <a href="https://acousticbrainz.org">AcousticBrainz</a>
          {/* It asks for this link in return for its data. */}
          {GETSONGBPM_KEY && (
            <>
              {' '}
              · <a href="https://getsongbpm.com">GetSongBPM</a>
            </>
          )}
        </p>
        <p>Chordingly by Big Cave Studios</p>
      </footer>
      <NavBar at="home" sets={sets} />
    </main>
  )
}

/** Only for those who approve songs, when there are any. */
function ToReview() {
  const { toReview } = useAccount()
  if (!toReview) return null
  return (
    <a className="link label" href={address({ screen: 'review' })}>
      To approve: {toReview}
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
