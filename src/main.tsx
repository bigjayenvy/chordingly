import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../brand/tokens.css'
import './app.css'
import { App } from './App'
import { loadOwnSongs } from './storage/songs'
import { applyTheme, loadTheme } from './theme/theme'

// Read the saved theme before the first paint of the app, so it never flashes.
const [theme, ownSongs] = await Promise.all([loadTheme(), loadOwnSongs()])
applyTheme(theme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialTheme={theme} initialSongs={ownSongs} />
  </StrictMode>,
)
