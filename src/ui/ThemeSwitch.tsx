import type { Theme } from '../theme/theme'

const OPTIONS: { value: Theme; name: string }[] = [
  { value: 'dark', name: 'Campfire' },
  { value: 'light', name: 'Daylight' },
]

export function ThemeSwitch({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  return (
    <fieldset className="theme-switch">
      <legend className="heading">Theme</legend>
      {OPTIONS.map(({ value, name }) => (
        <label key={value} className="theme-option label">
          <input
            type="radio"
            name="theme"
            value={value}
            checked={theme === value}
            onChange={() => onChange(value)}
          />
          {name}
        </label>
      ))}
    </fieldset>
  )
}
