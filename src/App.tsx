import { useState } from 'react'
import logoOnDark from '../brand/logos/logo-on-dark.svg'
import logoOnLight from '../brand/logos/logo-on-light.svg'
import { demoSong, librarySongs } from './songs/library'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import { SongSheet } from './ui/SongSheet'
import { ThemeSwitch } from './ui/ThemeSwitch'

// Temporary: a page for checking the type, themes and songs on a real phone.
// Home replaces it in step 6.
export function App({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme)

  function changeTheme(next: Theme) {
    setTheme(next)
    applyTheme(next)
    void saveTheme(next)
  }

  return (
    <main className="page">
      <header>
        <h1 className="logo">
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly" />
        </h1>
        <p className="body muted">Play chords accordingly</p>
      </header>

      <ThemeSwitch theme={theme} onChange={changeTheme} />

      <section>
        <h2 className="heading">Campfire View type</h2>
        <div className="card">
          <p className="chord-now chord">G</p>
          <p className="lyric-now">Someone knows</p>
          <p className="lyric-next next">Every coal a tiny sun</p>
        </div>
      </section>

      <section>
        <h2 className="heading">Included songs</h2>
        <SongSheet song={demoSong} open />
        {librarySongs.map((song) => (
          <SongSheet key={song.id} song={song} />
        ))}
      </section>
    </main>
  )
}
