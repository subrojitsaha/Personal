import { useEffect, useState } from 'react'
import { today } from './lib/dates'
import { Library } from './components/Library'
import { Progress } from './components/Progress'
import { Settings } from './components/Settings'
import { Today } from './components/Today'
import { Icon, NavContext, Panel, ToastHost, useNavStack } from './components/ui'

type Tab = 'today' | 'library' | 'progress' | 'settings'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Diary', icon: 'home' },
  { key: 'library', label: 'Foods', icon: 'book' },
  { key: 'progress', label: 'Progress', icon: 'chart' },
  { key: 'settings', label: 'Settings', icon: 'gear' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [date, setDate] = useState(today())
  const { stack, api } = useNavStack()

  // Jump back to today when the app is reopened on a new day.
  useEffect(() => {
    let last = today()
    const onVis = () => {
      if (document.visibilityState === 'visible' && today() !== last) {
        last = today()
        setDate(last)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return (
    <NavContext.Provider value={api}>
      <div className="app" aria-hidden={stack.length > 0 && !stack[stack.length - 1].closing}>
        <main className="tab-content">
          {tab === 'today' && <Today date={date} setDate={setDate} />}
          {tab === 'library' && <Library />}
          {tab === 'progress' && <Progress />}
          {tab === 'settings' && <Settings />}
        </main>
        <nav className="tabbar">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      </div>
      {stack.map((p) => (
        <Panel key={p.key} closing={p.closing}>
          {p.node}
        </Panel>
      ))}
      <ToastHost />
    </NavContext.Provider>
  )
}
