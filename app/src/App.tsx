import { useEffect, useRef, useState } from 'react'
import { today } from './lib/dates'
import { Library } from './components/Library'
import { Progress } from './components/Progress'
import { Settings } from './components/Settings'
import { Today } from './components/Today'
import { AddFood } from './components/AddFood'
import { Icon, NavContext, Panel, Sheet, ToastHost, useNavStack } from './components/ui'
import type { MealSlot } from './lib/db'

/** Guess the meal from the time of day, so the + button needs no extra choice. */
function mealNow(): MealSlot {
  const h = new Date().getHours()
  if (h < 11) return 'breakfast'
  if (h < 16) return 'lunch'
  if (h < 19) return 'snacks'
  return 'dinner'
}

type Tab = 'today' | 'library' | 'progress' | 'settings'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Home', icon: 'home' },
  { key: 'library', label: 'Saved', icon: 'bowl' },
  { key: 'progress', label: 'Progress', icon: 'chart' },
  { key: 'settings', label: 'Settings', icon: 'gear' },
]

export default function App() {
  const [tab, setTabRaw] = useState<Tab>('today')
  const [dir, setDir] = useState<'left' | 'right'>('right')
  const tabIndex = TABS.findIndex((t) => t.key === tab)
  const setTab = (next: Tab) => {
    if (next === tab) return
    setDir(TABS.findIndex((t) => t.key === next) > tabIndex ? 'right' : 'left')
    setTabRaw(next)
    window.scrollTo(0, 0)
  }

  // Drag the pill along the tab bar; release snaps to the nearest tab.
  const barRef = useRef<HTMLElement>(null)
  const drag = useRef<{ x0: number; start: number; moved: boolean } | null>(null)
  const [dragX, setDragX] = useState<number | null>(null)
  const slot = () => (barRef.current ? (barRef.current.clientWidth - 12) / TABS.length : 64)
  const onBarDown = (e: React.PointerEvent) => {
    drag.current = { x0: e.clientX, start: tabIndex * slot(), moved: false }
  }
  const onBarMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x0
    if (!d.moved && Math.abs(dx) < 8) return
    if (!d.moved) {
      d.moved = true
      barRef.current?.setPointerCapture(e.pointerId)
    }
    setDragX(Math.max(0, Math.min(d.start + dx, slot() * (TABS.length - 1))))
  }
  const onBarUp = () => {
    const d = drag.current
    drag.current = null
    if (!d?.moved || dragX == null) return setDragX(null)
    const i = Math.round(dragX / slot())
    setDragX(null)
    setTab(TABS[i].key)
  }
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
          <div key={tab} className={`tab-pane from-${dir}`}>
            {tab === 'today' && <Today date={date} setDate={setDate} />}
            {tab === 'library' && <Library />}
            {tab === 'progress' && <Progress />}
            {tab === 'settings' && <Settings />}
          </div>
        </main>
        <div className="dock">
          <nav
            className={`tabbar${dragX != null ? ' dragging' : ''}`}
            ref={barRef}
            onPointerDown={onBarDown}
            onPointerMove={onBarMove}
            onPointerUp={onBarUp}
            onPointerCancel={onBarUp}
            onClickCapture={(e) => {
              if (dragX != null) e.stopPropagation()
            }}
          >
            <span
              className="tab-pill"
              style={{ transform: dragX != null ? `translateX(${dragX}px) scale(1.08)` : `translateX(${tabIndex * 100}%)` }}
              aria-hidden="true"
            />
            {TABS.map((t) => (
              <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
                <Icon name={t.icon} size={21} />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          <button className="fab" aria-label="Log food" onClick={() => api.push(<AddFood date={date} meal={mealNow()} />)}>
            <Icon name="plus" size={26} />
          </button>
        </div>
      </div>
      {stack.map((p) =>
        p.sheet ? (
          <Sheet key={p.key} closing={p.closing}>
            {p.node}
          </Sheet>
        ) : (
          <Panel key={p.key} closing={p.closing}>
            {p.node}
          </Panel>
        ),
      )}
      <ToastHost />
    </NavContext.Provider>
  )
}
