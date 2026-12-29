import type { Theme } from '../theme/theme'
import { Icon } from './Icon'
import { address } from './useRoute'

type Props = { at: 'home' | 'sets' | 'account'; theme: Theme; onTheme: (theme: Theme) => void }

/** The menu, on Home and the pages it leads to. */
export function TopBar({ at, theme, onTheme }: Props) {
  const other = theme === 'dark' ? 'light' : 'dark'
  return (
    <nav className="top-bar" aria-label="Menu">
      {at !== 'home' && (
        <a className="label" href={address({ screen: 'home' })}>
          <Icon name="home" /> Home
        </a>
      )}
      <a className="label" href={address({ screen: 'sets' })} aria-current={at === 'sets' ? 'page' : undefined}>
        <Icon name="set" /> Set-lists
      </a>
      <a className="label" href={address({ screen: 'account' })} aria-current={at === 'account' ? 'page' : undefined}>
        <Icon name="account" /> Your account
      </a>
      {/* Named after what it changes to. */}
      <button type="button" className="label" onClick={() => onTheme(other)}>
        <Icon name={other === 'light' ? 'sun' : 'fire'} /> {other === 'light' ? 'Daylight' : 'Campfire'}
      </button>
    </nav>
  )
}
