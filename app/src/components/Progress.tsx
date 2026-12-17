import { useLiveQuery } from 'dexie-react-hooks'
import { db, entryTotal } from '../lib/db'
import { shiftDate, today, weekdayShort } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { useGoals, useStreaks } from '../lib/stats'
import { Icon } from './ui'

function useLastDays(n: number) {
  const t = today()
  return Array.from({ length: n }, (_, i) => shiftDate(t, i - n + 1))
}

export function Progress() {
  const goals = useGoals()
  const streaks = useStreaks()
  const days14 = useLastDays(14)
  const days35 = useLastDays(35)
  const t = today()

  const kcal = useLiveQuery(async () => {
    const rows = await db.entries.where('date').between(days14[7], t, true, true).toArray()
    const out: Record<string, number> = {}
    for (const e of rows) if (!e.deleted) out[e.date] = (out[e.date] ?? 0) + (entryTotal(e).kcal ?? 0)
    return out
  }, [t]) ?? {}

  const week = days14.slice(7)
  const loggedWeek = week.filter((d) => kcal[d])
  const avg = loggedWeek.length ? loggedWeek.reduce((a, d) => a + kcal[d], 0) / loggedWeek.length : 0
  const maxKcal = Math.max(goals.kcal * 1.2, ...week.map((d) => kcal[d] ?? 0))

  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Progress</h1>
      </div>

      <div className="streak-cards one">
        <div className={`card streak-card${streaks?.log.alive ? ' alive' : ''}`}>
          <Icon name="bolt" size={22} />
          <div className="streak-num">{streaks?.log.current ?? 0}</div>
          <div className="streak-label">day logging streak</div>
          <div className="muted small">Best {streaks?.log.best ?? 0}</div>
        </div>
      </div>

      <section className="card">
        <h2 className="card-title">Last 5 weeks</h2>
        <div className="heat">
          {days35.map((d) => (
            <div key={d} className={`heat-cell${streaks?.loggedDays.has(d) ? ' on' : ''}${d === t ? ' today' : ''}`} title={d} />
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Calories this week</h2>
        <p className="muted small">Average {fmt(avg)} cal on {loggedWeek.length} logged day{loggedWeek.length === 1 ? '' : 's'}, against a goal of {goals.kcal}</p>
        <div className="bars">
          {week.map((d) => {
            const v = kcal[d] ?? 0
            return (
              <div key={d} className="bar-col">
                <div className="bar-v" style={{ height: `${(v / maxKcal) * 100}%`, background: !v ? 'var(--track-strong)' : v > goals.kcal ? 'var(--over)' : 'var(--kcal)' }} />
                <span>{weekdayShort(d)}</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
