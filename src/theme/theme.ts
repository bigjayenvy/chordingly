import { readSetting, writeSetting } from '../storage/settings'

export type Theme = 'dark' | 'light'

const KEY = 'theme'

/** Dark is the default, whatever the device prefers (see brand-book.md). */
export async function loadTheme(): Promise<Theme> {
  return (await readSetting(KEY)) === 'light' ? 'light' : 'dark'
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  // Match the browser's own bar to the page background.
  const ground = getComputedStyle(root).getPropertyValue('--ground').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground)
}

export function saveTheme(theme: Theme) {
  return writeSetting(KEY, theme)
}
