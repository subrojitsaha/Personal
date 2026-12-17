import { useRef, useState } from 'react'
import { parseISODate, shiftDate, today } from '../lib/dates'
import { Icon } from './ui'

/** Seven-day strip. Each logged day gets a tick, others an empty circle. Drag sideways or use the arrows to slide to another week. */
export function WeekStrip({ date, setDate, logged }: { date: string; setDate: (d: string) => void; logged: Set<string> }) {
  const t = today()
  // Sunday-to-Saturday week containing the selected date.
  const d = parseISODate(date)
  const sunday = shiftDate(date, -d.getDay())
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(sunday, i))
  const viewRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; axis: '' | 'x' | 'y' } | null>(null)
  const [dx, setDx] = useState(0)
  const [anim, setAnim] = useState(false)
  const busy = useRef(false)

  const slide = (dir: 1 | -1) => {
    if (busy.current) return
    busy.current = true
    const w = viewRef.current?.offsetWidth ?? 320
    setAnim(true)
    setDx(-dir * w)
    window.setTimeout(() => {
      setAnim(false)
      setDate(shiftDate(date, dir * 7))
      setDx(dir * w)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setAnim(true)
          setDx(0)
          window.setTimeout(() => {
            setAnim(false)
            busy.current = false
          }, 260)
        }),
      )
    }, 200)
  }

  return (
    <div className="week">
      <button className="week-arrow" aria-label="Previous week" onClick={() => slide(-1)}>
        <Icon name="chevron-left" size={16} />
      </button>
      <div
        className="week-view"
        ref={viewRef}
        onTouchStart={(e) => {
          if (busy.current) return
          drag.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: '' }
          setAnim(false)
        }}
        onTouchMove={(e) => {
          const g = drag.current
          if (!g) return
          const mx = e.touches[0].clientX - g.x
          const my = e.touches[0].clientY - g.y
          if (!g.axis && (Math.abs(mx) > 6 || Math.abs(my) > 6)) g.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
          if (g.axis === 'x') setDx(mx)
        }}
        onTouchEnd={(e) => {
          const g = drag.current
          drag.current = null
          if (!g || g.axis !== 'x') return
          const mx = e.changedTouches[0].clientX - g.x
          if (Math.abs(mx) > 50) slide(mx < 0 ? 1 : -1)
          else {
            setAnim(true)
            setDx(0)
          }
        }}
      >
        <div className={`week-track${anim ? ' anim' : ''}`} style={{ transform: `translateX(${dx}px)` }}>
          {days.map((day) => {
            const dd = parseISODate(day)
            const cls = ['week-day', day === date ? 'sel' : '', day === t ? 'today' : '', day > t ? 'future' : ''].join(' ')
            return (
              <button key={day} className={cls} onClick={() => setDate(day)} aria-label={dd.toDateString() + (logged.has(day) ? ', logged' : '')} aria-pressed={day === date}>
                <span className="wd">{dd.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                {logged.has(day) ? <DoneTick /> : <i className="tick-empty" />}
              </button>
            )
          })}
        </div>
      </div>
      <button className="week-arrow" aria-label="Next week" onClick={() => slide(1)}>
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  )
}

/** Small illustrated tick for a day that has diary entries. */
export function DoneTick() {
  return (
    <svg className="done-tick" viewBox="0 0 18 18" width="22" height="22" aria-label="Logged">
      <defs>
        <linearGradient id="tick-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4BD38A" />
          <stop offset="1" stopColor="#1E9E5B" />
        </linearGradient>
      </defs>
      <circle cx="9" cy="9" r="8.5" fill="url(#tick-g)" />
      <path d="M3.6 6.4a6 6 0 0 1 6-3.6" stroke="#fff" strokeOpacity=".45" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M5.2 9.3l2.5 2.4 5-5.2" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
