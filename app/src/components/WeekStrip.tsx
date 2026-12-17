import { parseISODate, shiftDate, today } from '../lib/dates'
import { Icon } from './ui'

/** Seven-day strip. Each logged day gets a tick, others an empty circle; swipe or use the arrows to change week. */
export function WeekStrip({ date, setDate, logged }: { date: string; setDate: (d: string) => void; logged: Set<string> }) {
  const t = today()
  // Sunday-to-Saturday week containing the selected date.
  const d = parseISODate(date)
  const sunday = shiftDate(date, -d.getDay())
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(sunday, i))
  let sx = 0
  return (
    <div
      className="week"
      onTouchStart={(e) => (sx = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - sx
        if (Math.abs(dx) > 50) setDate(shiftDate(date, dx < 0 ? 7 : -7))
      }}
    >
      <button className="week-arrow" aria-label="Previous week" onClick={() => setDate(shiftDate(date, -7))}>
        <Icon name="chevron-left" size={16} />
      </button>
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
      <button className="week-arrow" aria-label="Next week" onClick={() => setDate(shiftDate(date, 7))}>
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
