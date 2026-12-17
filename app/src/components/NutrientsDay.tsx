import { friendlyDate } from '../lib/dates'
import { fmt, NUTRIENTS } from '../lib/nutrients'
import { totals, useEntries, useGoals } from '../lib/stats'
import { Bar, PanelHeader } from './ui'

const GROUPS = [
  { key: 'macro', title: 'Macros' },
  { key: 'detail', title: 'Fibre, sugar and fats' },
  { key: 'mineral', title: 'Minerals' },
  { key: 'vitamin', title: 'Vitamins' },
] as const

export function NutrientsDay({ date }: { date: string }) {
  const entries = useEntries(date)
  const goals = useGoals()
  const t = totals(entries)
  const goalOf = (k: string) => (k === 'protein' ? goals.protein : k === 'carbs' ? goals.carbs : k === 'fat' ? goals.fat : undefined)
  const colorOf = (k: string) => (k === 'protein' ? 'var(--protein)' : k === 'carbs' ? 'var(--carbs)' : k === 'fat' ? 'var(--fat)' : 'var(--ink-2)')
  const missing = entries.filter((e) => e.source === 'quick' || Object.keys(e.per).length <= 4).length

  return (
    <>
      <PanelHeader title={friendlyDate(date)} />
      <div className="panel-body">
        <h2 className="detail-title">Nutrients</h2>
        <p className="muted small">Bars show progress to an approximate adult daily value. Red means over a limit.</p>
        {missing > 0 && (
          <p className="hint">
            {missing} item{missing === 1 ? ' has' : 's have'} only calories and macros, so vitamins and minerals read low.
          </p>
        )}
        {GROUPS.map((g) => (
          <div key={g.key} className="card nut-group">
            <h3>{g.title}</h3>
            {NUTRIENTS.filter((d) => d.group === g.key).map((d) => {
              const v = t[d.key] ?? 0
              const max = goalOf(d.key) ?? d.dv ?? 0
              return (
                <div key={d.key} className="nut-row">
                  <div className="nut-top">
                    <span>{d.label}</span>
                    <span className="num">
                      {fmt(v, d.unit)}
                      {max ? <span className="muted"> / {fmt(max)}{d.limit ? ' max' : ''}</span> : null}
                    </span>
                  </div>
                  {max ? <Bar value={v} max={max} color={colorOf(d.key)} limit={d.limit} /> : null}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
