import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, entryTotal, save } from '../lib/db'
import { friendlyDate, shiftDate, today, weekdayShort } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { useGoals, useStreaks } from '../lib/stats'
import { Icon, NumberInput, Ring, toast } from './ui'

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

  const steps = useLiveQuery(async () => {
    const rows = await db.steps.where('date').between(days14[0], t, true, true).toArray()
    return Object.fromEntries(rows.filter((r) => !r.deleted).map((r) => [r.date, r.steps])) as Record<string, number>
  }, [t]) ?? {}

  const kcal = useLiveQuery(async () => {
    const rows = await db.entries.where('date').between(days14[7], t, true, true).toArray()
    const out: Record<string, number> = {}
    for (const e of rows) if (!e.deleted) out[e.date] = (out[e.date] ?? 0) + (entryTotal(e).kcal ?? 0)
    return out
  }, [t]) ?? {}

  const todaySteps = steps[t] ?? 0
  const maxSteps = Math.max(goals.steps, ...days14.map((d) => steps[d] ?? 0))
  const week = days14.slice(7)
  const loggedWeek = week.filter((d) => kcal[d])
  const avg = loggedWeek.length ? loggedWeek.reduce((a, d) => a + kcal[d], 0) / loggedWeek.length : 0
  const maxKcal = Math.max(goals.kcal * 1.2, ...week.map((d) => kcal[d] ?? 0))

  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Progress</h1>
      </div>

      <div className="streak-cards">
        <div className={`card streak-card${streaks?.log.alive ? ' alive' : ''}`}>
          <Icon name="bolt" size={22} />
          <div className="streak-num">{streaks?.log.current ?? 0}</div>
          <div className="streak-label">day logging streak</div>
          <div className="muted small">Best {streaks?.log.best ?? 0}</div>
        </div>
        <div className={`card streak-card steps${streaks?.steps.alive ? ' alive' : ''}`}>
          <Icon name="foot" size={22} />
          <div className="streak-num">{streaks?.steps.current ?? 0}</div>
          <div className="streak-label">day{streaks?.steps.current === 1 ? '' : 's'} at step goal</div>
          <div className="muted small">Best {streaks?.steps.best ?? 0}</div>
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

      <section className="card steps-card">
        <h2 className="card-title">Steps</h2>
        <div className="steps-top">
          <Ring value={todaySteps} max={goals.steps} size={120} stroke={11} color="var(--steps)" overOk>
            <div className="ring-num sm">{todaySteps.toLocaleString()}</div>
            <div className="ring-label">of {goals.steps.toLocaleString()}</div>
          </Ring>
          <StepEditor initialDate={t} current={steps} />
        </div>
        <div className="bars">
          {days14.map((d) => {
            const v = steps[d] ?? 0
            return (
              <div key={d} className="bar-col">
                <div className="bar-v" style={{ height: `${(v / maxSteps) * 100}%`, background: v >= goals.steps ? 'var(--steps)' : 'var(--track-strong)' }} />
                <span>{weekdayShort(d)}</span>
              </div>
            )
          })}
          <div className="goal-line" style={{ bottom: `${22 + (goals.steps / maxSteps) * 120}px` }} />
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Calories this week</h2>
        <p className="muted small">Average {fmt(avg)} kcal on {loggedWeek.length} logged day{loggedWeek.length === 1 ? '' : 's'}, against a goal of {goals.kcal}</p>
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

function StepEditor({ initialDate, current }: { initialDate: string; current: Record<string, number> }) {
  const [date, setDate] = useState(initialDate)
  const [val, setVal] = useState<number | undefined>(undefined)
  const shown = val ?? current[date]
  return (
    <div className="step-editor">
      <div className="step-date">
        <button className="icon-btn" aria-label="Previous day" onClick={() => { setDate(shiftDate(date, -1)); setVal(undefined) }}>
          <Icon name="chevron-left" size={16} />
        </button>
        <span>{friendlyDate(date)}</span>
        <button className="icon-btn" aria-label="Next day" disabled={date >= today()} onClick={() => { setDate(shiftDate(date, 1)); setVal(undefined) }}>
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
      <NumberInput value={shown} onChange={setVal} placeholder="Steps" />
      <button
        className="ghost-btn"
        onClick={async () => {
          if (val == null) return
          await save(db.steps, { id: date, date, steps: Math.round(val), source: 'manual', updatedAt: 0 })
          setVal(undefined)
          toast('Steps saved')
        }}
      >
        Save steps
      </button>
    </div>
  )
}
