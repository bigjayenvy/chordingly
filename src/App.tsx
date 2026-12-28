import { useState } from 'react'
import logoOnDark from '../brand/logos/logo-on-dark.svg'
import logoOnLight from '../brand/logos/logo-on-light.svg'
import { demoSong, librarySongs } from './songs/library'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import { Player } from './ui/Player'
import { ThemeSwitch } from './ui/ThemeSwitch'
import { openHome, openPlayer, usePlayingId } from './ui/useRoute'

const SONGS = [demoSong, ...librarySongs]

export function App({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme)
  // Only a tap on a song starts it. Reloading the player page waits for Play.
  const [chosen, setChosen] = useState<string>()
  const playingId = usePlayingId()
  const song = SONGS.find((s) => s.id === playingId)

  function changeTheme(next: Theme) {
    setTheme(next)
    applyTheme(next)
    void saveTheme(next)
  }

  if (song) {
    return (
      <Player
        key={song.id}
        song={song}
        playNow={chosen === song.id}
        onStop={() => {
          setChosen(undefined)
          openHome()
        }}
      />
    )
  }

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
              <button
                className="song"
                onClick={() => {
                  setChosen(id)
                  openPlayer(id)
                }}
              >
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
