import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { db, getSetting, MEAL_SLOTS, entryTotal, save, uid, type Entry, type MealSlot } from '../lib/db'
import { friendlyDate, shiftDate, today } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { totals, useDayKcal, useEntries, useGoals, useSteps, useStreaks } from '../lib/stats'
import { AddFood } from './AddFood'
import { EntryEditor } from './EntryEditor'
import { NutrientsDay } from './NutrientsDay'
import { Bar, Icon, PanelHeader, SwipeAction, SwipeRow, toast, useNav } from './ui'
import { WeekStrip } from './WeekStrip'
import { MonthCalendar } from './MonthCalendar'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const goals = useGoals()
  const steps = useSteps(date)
  const day = useDayKcal(date)
  const streaks = useStreaks()
  const t = totals(entries)
  const eaten = t.kcal ?? 0
  const left = day.goal - eaten
  const isToday = date === today()

  return (
    <div className="screen">
      <header className="today-head">
        <button
          className="today-title"
          aria-label="Open calendar"
          onClick={() => nav.push(<MonthCalendar date={date} logged={streaks?.loggedDays ?? new Set()} onPick={setDate} />, { sheet: true })}
        >
          <h1>{friendlyDate(date)}</h1>
          <svg className="title-caret" viewBox="0 0 12 8" width="14" height="10" aria-hidden="true">
            <path d="M1.2 1h9.6a.8.8 0 0 1 .6 1.3L6.6 7.1a.8.8 0 0 1-1.2 0L.6 2.3A.8.8 0 0 1 1.2 1z" fill="currentColor" />
          </svg>
        </button>
        {streaks && (
          <div className={`streak-pill${streaks.log.alive ? ' alive' : ''}`} aria-label={`${streaks.log.current} day logging streak`}>
            <StreakFlame />
            <b>{streaks.log.current}</b>
          </div>
        )}
      </header>
      <WeekStrip date={date} setDate={setDate} logged={streaks?.loggedDays ?? new Set()} />

      <section className="hero">
        <div className="kcal-line">
          <div className="kcal-head">
            <span className="kcal-of">
              <b>{Math.round(eaten).toLocaleString()}</b>
              <small>/{day.goal.toLocaleString()}</small>
              <StreakFlame />
            </span>
            <b className={left < 0 ? 'over' : ''}>
              {Math.round(Math.abs(left)).toLocaleString()} <small>cal {left >= 0 ? 'left' : 'over'}</small>
            </b>
          </div>
          <Bar value={eaten} max={day.goal} color="var(--haldi)" limit />
        </div>
        <div className="hero-macros">
          <Macro label="Protein" value={t.protein ?? 0} goal={goals.protein} color="var(--protein)" />
          <Macro label="Carbs" value={t.carbs ?? 0} goal={goals.carbs} color="var(--carbs)" />
          <Macro label="Fat" value={t.fat ?? 0} goal={goals.fat} color="var(--fat)" />
        </div>
      </section>
      <button className="more-link" onClick={() => nav.push(<NutrientsDay date={date} />)}>
        More nutrients <Icon name="chevron-right" size={14} />
      </button>

      <section className="meals-section">
        <div className="section-head">
          <h2>Meals</h2>
          <button className="link-btn strong" onClick={() => nav.push(<DiaryDay date={date} />)}>
            View diary
          </button>
        </div>
        <div className="meal-cards">
          {MEAL_SLOTS.map((m) => (
            <MealCard key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
          ))}
        </div>
      </section>
      <section className="meals-section">
        <div className="section-head">
          <h2>Tracker</h2>
        </div>
        <div className="steps-widget" aria-label="Steps">
          <MiniRing value={steps ?? 0} max={goals.steps} color="var(--steps, #2BA4D9)" label="">
            <Icon name="foot" size={26} />
          </MiniRing>
          <div className="sw-text">
            <span className="sw-label">Steps</span>
            <b>
              {(steps ?? 0).toLocaleString()}
              <small>/{goals.steps.toLocaleString()}</small>
            </b>
          </div>
          <button className="sw-sync" aria-label="Sync steps from Apple Health" onClick={() => void runStepsShortcut()}>
            Sync
          </button>
        </div>
        <div className="steps-widget active-widget" aria-label="Active calories">
          <span className="aw-icon" aria-hidden="true">
            <StreakFlame />
          </span>
          <div className="sw-text">
            <span className="sw-label">Active calories</span>
            <b>
              {Math.round(day.active).toLocaleString()}
              <small> cal</small>
            </b>
          </div>
          {day.added > 0 && <span className="aw-added">+{day.added.toLocaleString()} to target</span>}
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
      <span className={`macro-val${left < 0 ? ' over' : ''}`}>
        {Math.round(Math.abs(left))}g <small>{left >= 0 ? 'left' : 'over'}</small>
      </span>
      <Bar value={value} max={goal} color={color} />
    </div>
  )
}

/** Home: one line per meal. Tap opens the full diary for the day. */
function MealCard({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const t = totals(entries)
  const open = () => nav.push(<DiaryDay date={date} focus={meal} />)
  return (
    <section className="meal-card" onClick={open} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <div className="mc-main">
        <div className="mc-head">
          <h2>{label}</h2>
        </div>
        {entries.length ? (
          <>
            <p className="mc-items">
              <span className="mc-first">{clip(entries[0].name, 10)}</span>
              {entries.length > 1 && <span className="mc-more">and {entries.length - 1} more</span>}
            </p>
          </>
        ) : (
          <p className="mc-items muted">Nothing yet</p>
        )}
      </div>
      {entries.length > 0 && <span className="mc-kcal">{Math.round(t.kcal ?? 0)} cal</span>}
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
export function DiaryDay({ date: start, focus }: { date: string; focus?: MealSlot }) {
  const [date, setDate] = useState(start)
  const dayKcal = useDayKcal(date)
  const entries = useEntries(date)
  const t = totals(entries)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!focus) return
    const el = ref.current?.querySelector(`[data-meal="${focus}"]`)
    // Wait for the screen to slide in before scrolling within it.
    const id = setTimeout(() => el?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 340)
    return () => clearTimeout(id)
  }, [focus])
  return (
    <>
      <PanelHeader
        title={
          <span className="day-switch">
            <button aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
              <Icon name="chevron-left" size={20} />
            </button>
            <span>{friendlyDate(date)}</span>
            <button aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
              <Icon name="chevron-right" size={20} />
            </button>
          </span>
        }
      />
      <div className="panel-body diary" ref={ref}>
        <DayMini t={t} kcalGoal={dayKcal.goal} />
        <div className="diary-meals">
          {MEAL_SLOTS.map((m) => (
            <MealSection key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
          ))}
        </div>
      </div>
    </>
  )
}

/** Opens the iPhone Shortcut that sends today's steps to the sheet; the app re-pulls when you come back. */
async function runStepsShortcut() {
  const name = await getSetting<string>('stepsShortcut', 'MyPal steps')
  sessionStorage.setItem('stepsSyncAt', String(Date.now()))
  window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(name || 'MyPal steps')}`
}

function StreakFlame() {
  return (
    <svg className="streak-flame" viewBox="0 0 24 28" width="20" height="24" aria-hidden="true">
      <defs>
        <linearGradient id="flame-out" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#F2542D" />
          <stop offset="1" stopColor="#FF9A3C" />
        </linearGradient>
        <linearGradient id="flame-in" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FFB534" />
          <stop offset="1" stopColor="#FFE58A" />
        </linearGradient>
      </defs>
      <path d="M12 1.5c1 4.2 5.5 6.6 7.4 11 2.2 5.2-1.2 13-7.4 13S2.4 20 4.4 14.3c.9-2.6 2.8-3.9 3.3-6.6.9 1.2 1.3 2.6 1.3 4C11.4 9.6 11.5 5.6 12 1.5z" fill="url(#flame-out)" />
      <path d="M12.3 13c2.4 2.3 4.2 4.4 4.2 7.1a4.5 4.5 0 0 1-9 0c0-1.9 1-3.2 2.3-4.2.2 1 .7 1.7 1.4 2.1.1-1.8.4-3.3 1.1-5z" fill="url(#flame-in)" />
      <ellipse cx="9" cy="12" rx="1.2" ry="2.4" fill="#fff" opacity=".35" transform="rotate(20 9 12)" />
    </svg>
  )
}

function MiniRing({ value, max, color, label, children }: { value: number; max: number; color: string; label: string; children?: ReactNode }) {
  const r = 34
  const c = 2 * Math.PI * r
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <span className="mini-ring">
      <svg viewBox="0 0 76 76" width="76" height="76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--track)" strokeWidth="6" />
        <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${p * c} ${c}`} transform="rotate(-90 38 38)" opacity={p > 0 ? 1 : 0} />
      </svg>
      <span className="mini-ring-in">
        {children}
        <em>{label}</em>
      </span>
    </span>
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
              <i className="p">P {Math.round(t.protein ?? 0)}g</i>
              <i className="c">C {Math.round(t.carbs ?? 0)}g</i>
              <i className="f">F {Math.round(t.fat ?? 0)}g</i>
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
                {[e.unit === "g" ? `${fmt(e.amount)}g` : /^1 /.test(e.unit) ? `${fmt(e.amount)} ${e.unit.slice(2)}` : `${fmt(e.amount)} × ${e.unit}`, e.sub].filter(Boolean).join(", ")}
              </div>
            </div>
            <div className="row-side">
              <div className="row-kcal">{fmt(n.kcal)} cal</div>
            </div>
          </SwipeRow>
        )
      })}
      {entries.length === 0 ? (
        <SwipeAction label={`Copy yesterday's ${label.toLowerCase()}`} onAction={() => !busy && void copyYesterday()}>
          <p className="meal-empty">Swipe right to copy yesterday</p>
        </SwipeAction>
      ) : null}
    </section>
  )
}

/** Cut text to n characters, adding an ellipsis when it was longer. */
function clip(s: string, n: number) {
  const a = Array.from(s.trim())
  return a.length > n ? a.slice(0, n).join('').trimEnd() + '…' : s.trim()
}

/** Day summary: calorie ring plus protein, carbs and fats values. Used on Diary and Nutrients. */
export function DayMini({ t, kcalGoal }: { t: Partial<Record<string, number>>; kcalGoal: number }) {
  return (
    <div className="day-mini">
      <div className="dm-cal">
        <MiniRing value={t.kcal ?? 0} max={kcalGoal} color="var(--primary)" label="cal">
          <b>{Math.round(t.kcal ?? 0).toLocaleString()}</b>
        </MiniRing>
      </div>
      {(
        [
          ['Protein', t.protein, 'var(--protein)'],
          ['Carbs', t.carbs, 'var(--carbs)'],
          ['Fats', t.fat, 'var(--fat)'],
        ] as const
      ).map(([k, v, color]) => (
        <div key={k} className="dm-macro">
          <span style={{ color }}>
            <b>{Math.round(v ?? 0).toLocaleString()}</b>
            <small>g</small>
          </span>
          <em>{k}</em>
        </div>
      ))}
    </div>
  )
}
