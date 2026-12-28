import { useState } from 'react'
import logoOnDark from '../brand/logos/logo-on-dark.svg'
import logoOnLight from '../brand/logos/logo-on-light.svg'
import { applyTheme, saveTheme, type Theme } from './theme/theme'
import { ThemeSwitch } from './ui/ThemeSwitch'

// Build step 1: a page for checking the fonts and both themes on a real phone.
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
        <h2 className="heading">Sheet View type</h2>
        <pre className="card sheet">
          <span className="chord">{'G                 D'}</span>
          {'\nSomeone knows the harmony'}
        </pre>
      </section>
    </main>
  )
}
