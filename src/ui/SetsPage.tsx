import { songCount, type SetList } from '../songs/sets'
import type { Theme } from '../theme/theme'
import { Icon } from './Icon'
import { TopBar } from './TopBar'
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
  return (
    <main className="page ready">
      <TopBar at="lists" sets={sets.length} theme={theme} onTheme={onTheme} />
      <header>
        <h1 className="title">Set-lists</h1>
        <p className="body muted">Put the songs for a night in order, and play them one after another.</p>
      </header>
      {sets.length > 0 && <SetLinks sets={sets} />}
      <a className="button main label" href={address({ screen: 'new-set' })}>
        <Icon name="plus" /> Make a set-list
      </a>
    </main>
  )
}
