import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../brand/tokens.css'
import './app.css'
import { takeAnswer } from './account/signIn'
import { takePayPalReturn } from './premium/comeBack'
import { App } from './App'
import { followLinks } from './ui/useRoute'
import { fitTitles } from './ui/fitTitles'
import { hasMoved, samePage } from './moved'
import { Moved } from './ui/Moved'
import { GroupProvider } from './ui/GroupProvider'
import { loadSets } from './storage/sets'
import { loadPublished } from './storage/published'
import { loadUnfinished } from './storage/unfinished'
import { loadOwnSongs } from './storage/songs'
import { applyTheme, loadTheme } from './theme/theme'

// Before anything looks at the address.
const proof = takeAnswer()
takePayPalReturn()

// Read the saved theme before the first paint of the app, so it never flashes.
const [theme, ownSongs, sets, published, unfinished] = await Promise.all([loadTheme(), loadOwnSongs(), loadSets(), loadPublished(), loadUnfinished()])
applyTheme(theme)

fitTitles()
followLinks()
const leaving = hasMoved() && proof === undefined && navigator.onLine
const nothingHere = !ownSongs.length && !sets.length
if (leaving && nothingHere) location.replace(samePage())
else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {leaving ? (
        <Moved songs={ownSongs.length} sets={sets.length} />
      ) : (
        <GroupProvider>
          <App initialTheme={theme} initialSongs={ownSongs} initialSets={sets} initialPublished={published} initialUnfinished={unfinished} proof={proof} />
        </GroupProvider>
      )}
    </StrictMode>,
  )
}

// It loaded, so a later hiccup gets all its tries again.
sessionStorage.removeItem('load-tries')

// Keeps the app on the device for next time. Waits, so the first visit is quick.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const keep = () => void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
  if (document.readyState === 'complete') keep()
  else window.addEventListener('load', keep, { once: true })
}
