import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App.tsx'
import { initSync } from './lib/sync'
import { maybeSyncSheet } from './lib/sheet'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import './index.css'

registerSW({ immediate: true })
void navigator.storage?.persist?.()
initSync()
// Food logged from chat lands in the sheet; pull it on open, on return, and every 15 s while the app is on screen.
void maybeSyncSheet(0)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void maybeSyncSheet(0)
})
setInterval(() => {
  if (document.visibilityState === 'visible') void maybeSyncSheet(12 * 1000)
}, 15 * 1000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
