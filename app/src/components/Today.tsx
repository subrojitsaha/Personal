import { useState } from 'react'
import { db, MEAL_SLOTS, entryTotal, save, uid, type Entry, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, shiftDate, today } from '../lib/dates'
import { fmt, type Nutrients } from '../lib/nutrients'
import { totals, useEntries, useGoals, useSteps, useStreaks } from '../lib/stats'
import { AddFood } from './AddFood'
import { EntryEditor } from './EntryEditor'
import { NutrientsDay } from './NutrientsDay'
import { RecipeEditor } from './RecipeEditor'
import { Bar, Icon, Ring, toast, useNav } from './ui'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const goals = useGoals()
  const steps = useSteps(date)
  const streaks = useStreaks()
  const t = totals(entries)
  const eaten = t.kcal ?? 0
  const left = goals.kcal - eaten

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
          <Icon name="chevron-left" />
        </button>
        <button className="date-title" onClick={() => setDate(today())}>
          {friendlyDate(date)}
        </button>
        <button className="icon-btn" aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
          <Icon name="chevron-right" />
        </button>
      </div>

      <section className="card hero">
        <Ring value={eaten} max={goals.kcal}>
          <div className="ring-num">{fmt(Math.abs(left))}</div>
          <div className="ring-label">{left >= 0 ? 'kcal left' : 'kcal over'}</div>
        </Ring>
        <div className="hero-side">
          <Macro label="Protein" value={t.protein ?? 0} goal={goals.protein} color="var(--protein)" />
          <Macro label="Carbs" value={t.carbs ?? 0} goal={goals.carbs} color="var(--carbs)" />
          <Macro label="Fat" value={t.fat ?? 0} goal={goals.fat} color="var(--fat)" />
        </div>
        <div className="hero-foot">
          <span className="chip">
            <Icon name="flame" size={16} /> {fmt(eaten)} eaten
          </span>
          <span className="chip">
            <Icon name="foot" size={16} /> {steps != null ? steps.toLocaleString() : '–'} / {goals.steps.toLocaleString()}
          </span>
          {streaks && (
            <span className={`chip streak${streaks.log.alive ? ' alive' : ''}`}>
              <Icon name="bolt" size={16} /> {streaks.log.current} day{streaks.log.current === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <button className="link-row" onClick={() => nav.push(<NutrientsDay date={date} />)}>
          Nutrients and vitamins <Icon name="chevron-right" size={16} />
        </button>
      </section>

      {MEAL_SLOTS.map((m) => (
        <MealSection key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
      ))}
      {date === today() && streaks && !streaks.log.alive && streaks.log.current > 0 && (
        <p className="hint center">Log anything today to keep your {streaks.log.current}-day streak.</p>
      )}
    </div>
  )
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div className="macro">
      <div className="macro-top">
        <span>{label}</span>
        <span className="num">
          {fmt(value)}
          <span className="muted">/{goal}g</span>
        </span>
      </div>
      <Bar value={value} max={goal} color={color} />
    </div>
  )
}

function MealSection({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const [busy, setBusy] = useState(false)
  const t: Nutrients = totals(entries)

  async function copyYesterday() {
    setBusy(true)
    const prev = await db.entries.where('date').equals(shiftDate(date, -1)).filter((e) => !e.deleted && e.meal === meal).toArray()
    if (!prev.length) toast(`Nothing logged for ${label.toLowerCase()} yesterday`)
    for (const e of prev) await save(db.entries, { ...e, id: uid(), date, createdAt: Date.now() })
    setBusy(false)
  }

  function saveAsMeal() {
    const recipe: Recipe = {
      id: uid(),
      name: `${label} ${friendlyDate(date).toLowerCase()}`,
      items: entries.map((e) => ({
        foodId: e.refId,
        name: e.name,
        grams: e.gramsPerUnit ? e.amount * e.gramsPerUnit : 100,
        n: e.per100 ?? entryTotal(e),
      })),
      servings: 1,
      updatedAt: 0,
    }
    nav.push(<RecipeEditor recipe={recipe} isNew />)
  }

  return (
    <section className="card meal">
      <header className="meal-head">
        <h2>{label}</h2>
        <span className="num muted">{entries.length ? `${fmt(t.kcal)} kcal` : ''}</span>
      </header>
      {entries.map((e) => {
        const n = entryTotal(e)
        return (
          <button key={e.id} className="row" onClick={() => nav.push(<EntryEditor entry={e} />)}>
            <div className="row-main">
              <div className="row-title">{e.name}</div>
              <div className="row-sub">
                {fmt(e.amount)} {e.unit}
                {e.sub ? ` · ${e.sub}` : ''}
              </div>
            </div>
            <div className="row-side">
              <div className="num">{fmt(n.kcal)}</div>
              <div className="pcf">
                <i style={{ color: 'var(--protein)' }}>P {fmt(n.protein)}</i>
                <i style={{ color: 'var(--carbs)' }}>C {fmt(n.carbs)}</i>
                <i style={{ color: 'var(--fat)' }}>F {fmt(n.fat)}</i>
              </div>
            </div>
          </button>
        )
      })}
      <div className="meal-actions">
        <button className="add-btn" onClick={() => nav.push(<AddFood date={date} meal={meal} />)}>
          <Icon name="plus" size={18} /> Add food
        </button>
        {entries.length === 0 ? (
          <button className="ghost-btn" disabled={busy} onClick={copyYesterday}>
            <Icon name="copy" size={16} /> Copy yesterday
          </button>
        ) : (
          entries.length > 1 && (
            <button className="ghost-btn" onClick={saveAsMeal}>
              <Icon name="bowl" size={16} /> Save as meal
            </button>
          )
        )}
      </div>
    </section>
  )
}
