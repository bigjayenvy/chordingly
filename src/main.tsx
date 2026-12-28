import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../brand/tokens.css'
import './app.css'
import { App } from './App'
import { applyTheme, loadTheme } from './theme/theme'

// Read the saved theme before the first paint of the app, so it never flashes.
const theme = await loadTheme()
applyTheme(theme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialTheme={theme} />
  </StrictMode>,
)
