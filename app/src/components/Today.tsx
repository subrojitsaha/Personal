import { useState } from 'react'
import { db, MEAL_SLOTS, entryTotal, save, uid, type Entry, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, shiftDate, today } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { totals, useEntries, useGoals, useSteps, useStreaks } from '../lib/stats'
import { AddFood } from './AddFood'
import { EntryEditor } from './EntryEditor'
import { NutrientsDay } from './NutrientsDay'
import { RecipeEditor } from './RecipeEditor'
import { Bar, Dial, Icon, SwipeRow, toast, useCountUp, useNav } from './ui'
import { WeekStrip } from './WeekStrip'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const goals = useGoals()
  const steps = useSteps(date)
  const streaks = useStreaks()
  const t = totals(entries)
  const eaten = t.kcal ?? 0
  const left = goals.kcal - eaten
  const shown = useCountUp(Math.abs(left))
  const isToday = date === today()

  return (
    <div className="screen">
      <header className="today-head">
        <button className="today-title" onClick={() => setDate(today())}>
          <h1>{friendlyDate(date)}</h1>
          {!isToday && <span>Back to today</span>}
        </button>
        {streaks && (
          <div className={`streak-pill${streaks.log.alive ? ' alive' : ''}`} aria-label={`${streaks.log.current} day logging streak`}>
            <Icon name="bolt" size={16} />
            <b>{streaks.log.current}</b>
          </div>
        )}
      </header>
      <WeekStrip date={date} setDate={setDate} logged={streaks?.loggedDays ?? new Set()} />

      <section className="hero">
        <Dial value={eaten} max={goals.kcal}>
          <div className="dial-num">{fmt(shown)}</div>
          <div className="dial-label">{left >= 0 ? 'kcal left' : 'kcal over'}</div>
        </Dial>
        <div className="hero-stats">
          <div>
            <b>{fmt(eaten)}</b>
            <span>eaten</span>
          </div>
          <div>
            <b>{goals.kcal.toLocaleString()}</b>
            <span>goal</span>
          </div>
          <div>
            <b>{steps != null ? steps.toLocaleString() : '–'}</b>
            <span>steps</span>
          </div>
        </div>
        <div className="hero-macros">
          <Macro label="Protein" value={t.protein ?? 0} goal={goals.protein} color="var(--protein)" />
          <Macro label="Carbs" value={t.carbs ?? 0} goal={goals.carbs} color="var(--carbs)" />
          <Macro label="Fat" value={t.fat ?? 0} goal={goals.fat} color="var(--fat)" />
        </div>
        <button className="hero-link" onClick={() => nav.push(<NutrientsDay date={date} />)}>
          Vitamins and minerals <Icon name="chevron-right" size={16} />
        </button>
      </section>

      <div className="meals">
        {MEAL_SLOTS.map((m) => (
          <MealSection key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
        ))}
      </div>
      {isToday && streaks && !streaks.log.alive && streaks.log.current > 0 && (
        <p className="nudge">Log anything today to keep your {streaks.log.current}-day streak.</p>
      )}
    </div>
  )
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div className="macro">
      <span className="macro-label">{label}</span>
      <span className="macro-val">
        {fmt(value)}
        <small> / {goal} g</small>
      </span>
      <Bar value={value} max={goal} color={color} />
    </div>
  )
}

function MealSection({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const [busy, setBusy] = useState(false)
  const t = totals(entries)

  async function copyYesterday() {
    setBusy(true)
    const prev = await db.entries.where('date').equals(shiftDate(date, -1)).filter((e) => !e.deleted && e.meal === meal).toArray()
    if (!prev.length) toast(`No ${label.toLowerCase()} logged yesterday`)
    else {
      for (const e of prev) await save(db.entries, { ...e, id: uid(), date, createdAt: Date.now() })
      toast(`Copied ${prev.length} item${prev.length === 1 ? '' : 's'}`)
    }
    setBusy(false)
  }

  function saveAsMeal() {
    const recipe: Recipe = {
      id: uid(),
      name: `My ${label.toLowerCase()}`,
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

  async function remove(e: Entry) {
    await save(db.entries, { ...e, deleted: true })
    toast(`Removed ${e.name}`, { label: 'Undo', run: () => void save(db.entries, { ...e, deleted: false }) })
  }

  return (
    <section className="meal">
      <header className="meal-head">
        <div>
          <h2>{label}</h2>
          {entries.length > 0 && <span className="meal-kcal">{fmt(t.kcal)} kcal</span>}
        </div>
        <button className="meal-add" aria-label={`Add to ${label}`} onClick={() => nav.push(<AddFood date={date} meal={meal} />)}>
          <Icon name="plus" size={20} />
        </button>
      </header>
      {entries.map((e) => {
        const n = entryTotal(e)
        return (
          <SwipeRow key={e.id} onClick={() => nav.push(<EntryEditor entry={e} />, { sheet: true })} onDelete={() => void remove(e)}>
            <div className="row-main">
              <div className="row-title">{e.name}</div>
              <div className="row-sub">
                {e.unit === "g" ? `${fmt(e.amount)} g` : /^1 /.test(e.unit) ? `${fmt(e.amount)} ${e.unit.slice(2)}` : `${fmt(e.amount)} × ${e.unit}`}
              </div>
            </div>
            <div className="row-side">
              <div className="row-kcal">{fmt(n.kcal)}</div>
              <div className="pcf">
                <i className="p">{fmt(n.protein)}</i>
                <i className="c">{fmt(n.carbs)}</i>
                <i className="f">{fmt(n.fat)}</i>
              </div>
            </div>
          </SwipeRow>
        )
      })}
      {entries.length === 0 ? (
        <button className="meal-empty" disabled={busy} onClick={copyYesterday}>
          Nothing yet. Copy yesterday's {label.toLowerCase()}
        </button>
      ) : (
        entries.length > 1 && (
          <button className="meal-empty" onClick={saveAsMeal}>
            Save these {entries.length} as a meal
          </button>
        )
      )}
    </section>
  )
}
