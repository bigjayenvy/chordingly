import { useEffect, useState } from 'react'
import logoOnDark from '../brand/logos/logo-on-dark.svg'
import logoOnLight from '../brand/logos/logo-on-light.svg'
import { loadPreferences, type SongPreferences } from './player/preferences'
import { demoSong, librarySongs } from './songs/library'
import type { Song } from './songs/types'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import { Player } from './ui/Player'
import { SongReady } from './ui/SongReady'
import { ThemeSwitch } from './ui/ThemeSwitch'
import { goTo, replaceWith, useRoute, type Route } from './ui/useRoute'

const SONGS = [demoSong, ...librarySongs]

export function App({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme)
  const route = useRoute()
  const song = route.screen === 'home' ? undefined : SONGS.find((s) => s.id === route.id)

  function changeTheme(next: Theme) {
    setTheme(next)
    applyTheme(next)
    void saveTheme(next)
  }

  if (song) return <SongScreens key={song.id} song={song} screen={route.screen} />

  // Temporary: a list for trying the player. Home replaces it in step 6.
  return (
    <main className="page">
      <header>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">Play chords accordingly</p>
      </header>

      <section>
        <h2 className="heading">Ready to play</h2>
        <ul className="songs">
          {SONGS.map(({ id, title, composer }) => (
            <li key={id}>
              <button className="song" onClick={() => goTo({ screen: 'song', id })}>
                <span className="label">{title}</span>
                <span className="small muted">{composer}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ThemeSwitch theme={theme} onChange={changeTheme} />
    </main>
  )
}

/** Song ready and the player, which share the song's saved key, tempo and view. */
function SongScreens({ song, screen }: { song: Song; screen: Route['screen'] }) {
  const [saved, setSaved] = useState<{ screen: Route['screen']; preferences: SongPreferences }>()
  // True once we moved here from inside the app. Then Stop and Back can go
  // back, and the player may start by itself. A reload waits for Play.
  const [pressedPlay, setPressedPlay] = useState(false)

  useEffect(() => {
    let current = true
    void loadPreferences(song.id).then((preferences) => {
      if (current) setSaved({ screen, preferences })
    })
    return () => {
      current = false
    }
  }, [song.id, screen])

  // Wait for this screen's own read, so a new key or tempo always shows.
  if (saved?.screen !== screen) return null

  if (screen === 'play') {
    return (
      <Player
        song={song}
        saved={saved.preferences}
        playNow={pressedPlay}
        onStop={() => {
          if (pressedPlay) history.back()
          else replaceWith({ screen: 'song', id: song.id })
          setPressedPlay(false)
        }}
      />
    )
  }
  return (
    <SongReady
      song={song}
      saved={saved.preferences}
      onPlay={() => {
        setPressedPlay(true)
        goTo({ screen: 'play', id: song.id })
      }}
      onBack={() => goTo({ screen: 'home' })}
    />
  )
}
