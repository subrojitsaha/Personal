import { parseISODate, shiftDate, today } from '../lib/dates'
import { Icon } from './ui'

/** Seven-day strip. Each logged day gets a dot; swipe or use the arrows to change week. */
export function WeekStrip({ date, setDate, logged }: { date: string; setDate: (d: string) => void; logged: Set<string> }) {
  const t = today()
  // Monday-to-Sunday week containing the selected date.
  const d = parseISODate(date)
  const monday = shiftDate(date, -((d.getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))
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
          <button key={day} className={cls} onClick={() => setDate(day)} aria-label={dd.toDateString()} aria-pressed={day === date}>
            <span className="wd">{dd.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            <span className="dn">{dd.getDate()}</span>
            <i className={logged.has(day) ? 'on' : ''} />
          </button>
        )
      })}
      <button className="week-arrow" aria-label="Next week" onClick={() => setDate(shiftDate(date, 7))}>
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  )
}
