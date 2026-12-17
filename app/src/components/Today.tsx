import { useEffect, useRef, useState } from 'react'
import { db, MEAL_SLOTS, entryTotal, save, uid, type Entry, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, shiftDate, today } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { totals, useEntries, useGoals, useSteps, useStreaks } from '../lib/stats'
import { AddFood } from './AddFood'
import { EntryEditor } from './EntryEditor'
import { NutrientsDay } from './NutrientsDay'
import { RecipeEditor } from './RecipeEditor'
import { Bar, Icon, SwipeRow, toast, useNav } from './ui'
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
        <div className="kcal-line">
          <div className="kcal-head">
            <span>Calories</span>
            <b className={left < 0 ? 'over' : ''}>
              {Math.round(Math.abs(left)).toLocaleString()} {left >= 0 ? 'left' : 'over'}
            </b>
          </div>
          <Bar value={eaten} max={goals.kcal} color="var(--haldi)" limit />
          <div className="kcal-sum">
            {goals.kcal.toLocaleString()} goal − {Math.round(eaten).toLocaleString()} food
            {steps != null && <span className="kcal-steps">{steps.toLocaleString()} steps</span>}
          </div>
        </div>
        <div className="hero-macros">
          <Macro label="Protein" value={t.protein ?? 0} goal={goals.protein} color="var(--protein)" />
          <Macro label="Carbs" value={t.carbs ?? 0} goal={goals.carbs} color="var(--carbs)" />
          <Macro label="Fat" value={t.fat ?? 0} goal={goals.fat} color="var(--fat)" />
        </div>
        <button className="hero-link" onClick={() => nav.push(<NutrientsDay date={date} />)}>
          More nutrients <Icon name="chevron-right" size={16} />
        </button>
      </section>

      <section className="meals-section">
        <div className="section-head">
          <h2>Meals</h2>
          <button className="link-btn strong" onClick={() => nav.push(<DiaryDay date={date} />, { sheet: true })}>
            View diary
          </button>
        </div>
        <div className="meal-cards">
          {MEAL_SLOTS.map((m) => (
            <MealCard key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
          ))}
        </div>
      </section>
      {isToday && streaks && !streaks.log.alive && streaks.log.current > 0 && (
        <p className="nudge">Log anything today to keep your {streaks.log.current}-day streak.</p>
      )}
    </div>
  )
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const left = goal - value
  return (
    <div className="macro">
      <span className="macro-label">{label}</span>
      <span className={`macro-val${left < 0 ? ' over' : ''}`}>{Math.round(Math.abs(left))} g</span>
      <span className="macro-of">{left >= 0 ? 'left' : 'over'} of {goal} g</span>
      <Bar value={value} max={goal} color={color} />
    </div>
  )
}

/** Home: one line per meal. Tap opens the full diary for the day. */
function MealCard({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const t = totals(entries)
  const open = () => nav.push(<DiaryDay date={date} focus={meal} />, { sheet: true })
  return (
    <section className="meal-card" onClick={open} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <div className="mc-main">
        <div className="mc-head">
          <h2>{label}</h2>
          {entries.length > 0 && <span className="mc-kcal">{Math.round(t.kcal ?? 0)} cal</span>}
        </div>
        {entries.length ? (
          <>
            <p className="mc-items">
              <span className="mc-first">{entries[0].name}</span>
              {entries.length > 1 && <span className="mc-more">and {entries.length - 1} more</span>}
            </p>
          </>
        ) : (
          <p className="mc-items muted">Nothing yet</p>
        )}
      </div>
      <button
        className="meal-add"
        aria-label={`Add to ${label}`}
        onClick={(e) => {
          e.stopPropagation()
          nav.push(<AddFood date={date} meal={meal} />)
        }}
      >
        <Icon name="plus" size={20} />
      </button>
    </section>
  )
}

/** Full diary for one day: every meal, every dish, in order. */
export function DiaryDay({ date, focus }: { date: string; focus?: MealSlot }) {
  const entries = useEntries(date)
  const t = totals(entries)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!focus) return
    const el = ref.current?.querySelector(`[data-meal="${focus}"]`)
    // Wait for the sheet to slide in before scrolling within it.
    const id = setTimeout(() => el?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 380)
    return () => clearTimeout(id)
  }, [focus])
  return (
    <div className="panel-body diary" ref={ref}>
      <div className="diary-head">
        <h2>Diary</h2>
        <span className="muted small">
          {friendlyDate(date)}, {Math.round(t.kcal ?? 0).toLocaleString()} cal
        </span>
      </div>
      <div className="diary-meals">
        {MEAL_SLOTS.map((m) => (
          <MealSection key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
        ))}
      </div>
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
    <section className="meal" data-meal={meal}>
      <header className="meal-head">
        <div>
          <h2>{label}</h2>
          {entries.length > 0 && (
            <span className="meal-kcal">
              <b>{Math.round(t.kcal ?? 0)} cal</b>
              <i className="p">P {Math.round(t.protein ?? 0)} g</i>
              <i className="c">C {Math.round(t.carbs ?? 0)} g</i>
              <i className="f">F {Math.round(t.fat ?? 0)} g</i>
            </span>
          )}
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
              <div className="row-kcal">{fmt(n.kcal)} cal</div>
              <div className="pcf">
                <i className="p">P {fmt(n.protein)}</i>
                <i className="c">C {fmt(n.carbs)}</i>
                <i className="f">F {fmt(n.fat)}</i>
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
