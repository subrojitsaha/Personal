import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App.tsx'
import { initSync } from './lib/sync'
import { maybeSyncSheet } from './lib/sheet'
import { expandRecipeEntries } from './lib/db'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import './index.css'

registerSW({ immediate: true })
void navigator.storage?.persist?.()
initSync()
// Food logged from chat lands in the sheet; pull it on open, on return, and every 15 s while the app is on screen.
void expandRecipeEntries()
void maybeSyncSheet(0)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  void maybeSyncSheet(0)
  // Back from the steps Shortcut: the sheet takes a few seconds to update, so pull again shortly.
  const asked = Number(sessionStorage.getItem('stepsSyncAt') ?? 0)
  if (Date.now() - asked < 3 * 60 * 1000) {
    sessionStorage.removeItem('stepsSyncAt')
    for (const ms of [3000, 7000, 12000]) setTimeout(() => void maybeSyncSheet(0), ms)
  }
})
setInterval(() => {
  if (document.visibilityState === 'visible') void maybeSyncSheet(12 * 1000)
}, 15 * 1000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
