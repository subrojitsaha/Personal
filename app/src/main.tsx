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
void maybeSyncSheet()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void maybeSyncSheet()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
