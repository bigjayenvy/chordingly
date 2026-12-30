import type { Theme } from '../theme/theme'
import { Icon } from './Icon'
import { address } from './useRoute'

type Props = { at: 'home' | 'lists'; sets: number; theme: Theme; onTheme: (theme: Theme) => void }

/** The menu, on Home and the pages with lists. */
export function TopBar({ at, sets, theme, onTheme }: Props) {
  const other = theme === 'dark' ? 'light' : 'dark'
  return (
    <nav className="top-bar" aria-label="Menu">
      {at !== 'home' && (
        <a className="label" href={address({ screen: 'home' })}>
          <Icon name="home" /> Home
        </a>
      )}
      {at === 'home' && (
        <a className="label" href={address({ screen: 'songs', list: 'everyone' })}>
          <Icon name="song" /> Songs
        </a>
      )}
      <a className="label" href={address({ screen: 'sets' })} aria-current={location.hash === '#/sets' ? 'page' : undefined}>
        <span className="with-badge">
          <Icon name="set" />
          {sets > 0 && (
            <span className="badge small" aria-hidden="true">
              {sets}
            </span>
          )}
        </span>
        Set-lists
      </a>
      <a className="label" href={address({ screen: 'account' })}>
        <Icon name="person" /> Your Account
      </a>
      {/* Named after what it changes to. */}
      <button type="button" className="label" onClick={() => onTheme(other)}>
        <Icon name={other === 'light' ? 'sun' : 'fire'} /> {other === 'light' ? 'Daylight' : 'Campfire'}
      </button>
    </nav>
  )
}
