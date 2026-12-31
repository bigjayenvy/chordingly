import type { ReactNode } from 'react'
import logoOnDark from '../../brand/logos/logo-on-dark.svg'
import logoOnLight from '../../brand/logos/logo-on-light.svg'
import type { Theme } from '../theme/theme'
import { Icon, type IconName } from './Icon'
import { address, type Route } from './useRoute'

export type Tab = 'home' | 'sets' | 'songs' | 'account'
const TABS: [Tab, string, IconName, Route][] = [
  ['home', 'Home', 'home', { screen: 'home' }],
  ['sets', 'Set-lists', 'set', { screen: 'sets' }],
  ['songs', 'Your songs', 'song', { screen: 'songs', list: 'own' }],
  ['account', 'Account', 'person', { screen: 'account' }],
]

/** The menu, at the bottom of the pages it leads to. */
export function NavBar({ at, sets = 0 }: { at: Tab; /** How many set-lists there are. */ sets?: number }) {
  return (
    <nav className="nav-bar" aria-label="Menu">
      {TABS.map(([tab, name, icon, route]) => (
        <a key={tab} className="small" href={address(route)} aria-current={tab === at ? 'page' : undefined}>
          <span className="with-badge">
            <Icon name={icon} />
            {tab === 'sets' && sets > 0 && (
              <span className="badge small" aria-hidden="true">
                {sets}
              </span>
            )}
          </span>
          {name}
        </a>
      ))}
    </nav>
  )
}

/** Named after what it changes to. */
export function ThemeButton({ theme, onTheme }: { theme: Theme; onTheme: (theme: Theme) => void }) {
  const other = theme === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className="icon-button round" aria-label={other === 'light' ? 'Daylight' : 'Campfire'} onClick={() => onTheme(other)}>
      <Icon name={other === 'light' ? 'sun' : 'fire'} />
    </button>
  )
}

/** On top of the lists: whose app it is, the theme and the account. */
export function AppHeader({ theme, onTheme, children }: { theme: Theme; onTheme: (theme: Theme) => void; children?: ReactNode }) {
  return (
    <header className="app-header">
      <div>
        <a href={address({ screen: 'home' })}>
          <img src={theme === 'dark' ? logoOnDark : logoOnLight} alt="Chordingly, to Home" />
        </a>
        <ThemeButton theme={theme} onTheme={onTheme} />
        <a className="icon-button round" aria-label="Your account" href={address({ screen: 'account' })}>
          <Icon name="person" />
        </a>
      </div>
      {children}
    </header>
  )
}

/** The first row of a page: back, and what else belongs on top. */
export function PageTop({ onBack, children }: { onBack: () => void; children?: ReactNode }) {
  return (
    <div className="page-top">
      <button type="button" className="label" onClick={onBack}>
        <Icon name="back" /> Back
      </button>
      {children}
    </div>
  )
}
