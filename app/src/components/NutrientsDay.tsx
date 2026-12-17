import { friendlyDate } from '../lib/dates'
import { fmt, NUTRIENTS } from '../lib/nutrients'
import { totals, useEntries, useGoals } from '../lib/stats'
import { DayMini } from './Today'
import { PanelHeader } from './ui'

const GROUPS = [
  { key: 'detail', title: 'Fibre, sugar and fats' },
  { key: 'mineral', title: 'Minerals' },
  { key: 'vitamin', title: 'Vitamins' },
] as const

export function NutrientsDay({ date }: { date: string }) {
  const entries = useEntries(date)
  const goals = useGoals()
  const t = totals(entries)
  const missing = entries.filter((e) => e.source === 'quick' || Object.keys(e.per).length <= 4).length

  return (
    <>
      <PanelHeader title={friendlyDate(date)} />
      <div className="panel-body nutrients">
        <header className="nut-head">
          <h2 className="detail-title">Nutrients</h2>
          {missing > 0 && (
            <p className="muted small">
              {missing} item{missing === 1 ? ' has' : 's have'} only calories and macros, so vitamins and minerals read low.
            </p>
          )}
        </header>
        <DayMini t={t} kcalGoal={goals.kcal} />
        {GROUPS.map((g) => (
          <section key={g.key} className="nut-section">
            <h3>{g.title}</h3>
            <div className="nut-list">
              {NUTRIENTS.filter((d) => d.group === g.key).map((d) => {
                const v = t[d.key] ?? 0
                const over = d.limit && d.dv ? v > d.dv : false
                return (
                  <div key={d.key} className="nut-item">
                    <span>{d.label}</span>
                    <b className={over ? 'over' : ''}>{fmt(v)}{d.unit}</b>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
