import { songCount, type SetList } from '../songs/sets'
import { canPlayTogether } from '../group/useGroup'
import type { Theme } from '../theme/theme'
import { FREE_SETS } from '../premium/limits'
import { hasAccounts } from '../account/useAccount'
import { Icon, IN_PREMIUM, PremiumMark } from './Icon'
import { AppHeader, NavBar } from './NavBar'
import { address } from './useRoute'
import { useScreen } from './useScreen'

export function SetLinks({ sets }: { sets: SetList[] }) {
  return (
    <ul className="songs">
      {sets.map((set) => (
        <li key={set.id}>
          <a className="song" href={address({ screen: 'set', setId: set.id, step: 'list' })}>
            <span className="label">{set.name}</span>
            <span className="small muted song-credit">{songCount(set.songs.length)}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function SetsPage({ sets, theme, onTheme }: { sets: SetList[]; theme: Theme; onTheme: (theme: Theme) => void }) {
  useScreen('Set-lists')
  // The first one is free.
  const another = hasAccounts && sets.length >= FREE_SETS
  return (
    <main className="page ready with-nav lists">
      <AppHeader theme={theme} onTheme={onTheme} />
      <header>
        <h1 className="title">Set-lists</h1>
        <p className="body muted">
          Line up your songs for a gig or a show, and play them one after another.
          {canPlayTogether && ' With Share and Play, your bandmates, other players and even your fans can follow along on their own phones.'}
        </p>
      </header>
      {sets.length > 0 && <SetLinks sets={sets} />}
      <a className="button main label" aria-description={another ? IN_PREMIUM : undefined} href={address({ screen: 'new-set' })}>
        <Icon name="plus" /> Make a set-list {another && <PremiumMark />}
      </a>
      <NavBar at="sets" sets={sets.length} />
    </main>
  )
}
