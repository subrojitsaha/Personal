import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { entryTotal } from '../lib/db'
import { db, getSetting, MEAL_SLOTS, save, setSetting, uid, type Food, type MealSlot, type Recipe } from '../lib/db'
import { fmt, withKcal, type Nutrients } from '../lib/nutrients'
import { matchScore, searchIfct, searchOFF, searchUSDA } from '../lib/search'
import { maybeSyncSheet, syncSheet } from '../lib/sheet'
import { defaultUnit, FoodDetail, logFood } from './FoodDetail'
import { FoodEditor, NutrientForm } from './FoodEditor'
import { LabelScan } from './LabelScan'
import { RecipeLog } from './RecipeLog'
import { Icon, PanelHeader, Segmented, toast, useNav } from './ui'
import { friendlyDate, today } from '../lib/dates'

type Tab = 'all' | 'mine' | 'meals'

export function AddFood({ date, meal: initialMeal }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const opened = useRef(Date.now())
  const added = useLiveQuery(() => db.entries.where('date').equals(date).filter((e) => !e.deleted && e.createdAt >= opened.current).toArray(), [date]) ?? []
  const addedKcal = added.reduce((a, e) => a + (entryTotal(e).kcal ?? 0), 0)
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const [hasKey, setHasKey] = useState(false)
  const [sheetUrl, setSheetUrl] = useState('')
  const [pulling, setPulling] = useState(false)
  useEffect(() => {
    void getSetting('anthropicKey', '').then((k) => setHasKey(!!k))
    void getSetting('sheetUrl', '').then((u) => {
      setSheetUrl(u)
      // Foods added to the sheet should be here by the time you look.
      if (u) void maybeSyncSheet(5 * 1000)
    })
  }, [])
  async function connectSheet(url: string) {
    await setSetting('sheetUrl', url.trim())
    setSheetUrl(url.trim())
    await pullSheet()
  }
  async function pullSheet() {
    setPulling(true)
    try {
      const r = await syncSheet()
      toast(r && (r.added || r.updated || r.logged) ? [r.added + r.updated && `${r.added + r.updated} food${r.added + r.updated === 1 ? '' : 's'}`, r.logged && `${r.logged} logged`].filter(Boolean).join(', ') + ' from your sheet' : 'Your sheet is up to date')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not read the sheet')
    }
    setPulling(false)
  }
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [ifct, setIfct] = useState<Food[]>([])
  const [online, setOnline] = useState<{ off: Food[]; usda: Food[]; errors: string[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const abort = useRef<AbortController | null>(null)

  const foods = useLiveQuery(() => db.foods.filter((f) => !f.deleted && !f.hidden).toArray(), []) ?? []
  const recipes = useLiveQuery(() => db.recipes.filter((r) => !r.deleted).toArray(), []) ?? []

  useEffect(() => {
    setOnline(null)
    if (q.trim().length < 2) return setIfct([])
    let live = true
    void searchIfct(q).then((r) => live && setIfct(r))
    return () => {
      live = false
    }
  }, [q])

  const mine = useMemo(() => foods.filter((f) => f.mine), [foods])
  const recent = useMemo(() => foods.filter((f) => f.lastUsed).sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0)).slice(0, 25), [foods])

  const filter = <T extends { name: string; category?: string }>(list: T[]) =>
    q.trim() ? list.map((x) => ({ x, s: Math.max(matchScore(x.name, q), x.category ? matchScore(x.category, q) * 0.9 : 0) })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).map((y) => y.x) : list

  async function searchOnline() {
    if (q.trim().length < 2) return
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setLoading(true)
    const key = await getSetting<string>('usdaKey', '')
    const [off, usda] = await Promise.allSettled([searchOFF(q, ctl.signal), searchUSDA(q, key, ctl.signal)])
    if (ctl.signal.aborted) return
    const errors: string[] = []
    if (off.status === 'rejected') errors.push(off.reason instanceof Error ? off.reason.message : 'Open Food Facts failed')
    if (usda.status === 'rejected') errors.push(usda.reason instanceof Error ? usda.reason.message : 'USDA failed')
    setOnline({ off: off.status === 'fulfilled' ? off.value : [], usda: usda.status === 'fulfilled' ? usda.value : [], errors })
    setLoading(false)
  }

  const open = (f: Food) => nav.push(<FoodDetail food={f} date={date} meal={meal} />, { sheet: true })
  const openRecipe = (r: Recipe) => nav.push(<RecipeLog recipe={r} date={date} meal={meal} />, { sheet: true })
  // One tap: log the last portion used, or the first serving, or 100 g.
  const quick = async (f: Food) => {
    const u = f.lastUnit ? ([...f.servings, { label: 'g', grams: 1 }].find((x) => x.label === f.lastUnit) ?? defaultUnit(f)) : defaultUnit(f)
    const amt = f.lastUnit && f.lastAmount ? f.lastAmount : u.label === 'g' ? 100 : 1
    await logFood(f, date, meal, amt, u)
    setJustAdded(f.id)
    setTimeout(() => setJustAdded((x) => (x === f.id ? null : x)), 900)
  }

  const myMatches = filter(mine)
  const recipeMatches = filter(recipes)
  const recentMatches = q.trim() ? filter(recent.filter((f) => !f.mine)) : recent

  return (
    <>
      <PanelHeader
        title={
          <label className="meal-switch">
            <select value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)} aria-label="Meal">
              {MEAL_SLOTS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <span>{MEAL_SLOTS.find((m) => m.key === meal)!.label}</span>
            <Icon name="chevron-down" size={14} />
          </label>
        }
        right={date !== today() ? <span className="muted small">{friendlyDate(date)}</span> : null}
      />
      <div className="panel-body tight has-tray">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            void searchOnline()
          }}
        >
          <Icon name="search" size={18} />
          <input autoFocus placeholder="Search paneer, atta, oats" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          {q && (
            <button type="button" className="icon-btn" aria-label="Clear" onClick={() => setQ('')}>
              <Icon name="close" size={16} />
            </button>
          )}
        </form>

        <div className="actions">
          {hasKey ? (
            <button className="action scan" onClick={() => nav.push(<LabelScan date={date} meal={meal} />)}>
              <Icon name="camera" size={20} />
              <span>
                <b>Scan a label</b>
                <small>Photo plus grams, AI does the maths</small>
              </span>
            </button>
          ) : sheetUrl ? (
            <button className="action scan" disabled={pulling} onClick={pullSheet}>
              <Icon name="sync" size={20} />
              <span>
                <b>{pulling ? 'Pulling your sheet' : 'Pull new foods from your sheet'}</b>
                <small>Labels you sent to Claude show up in Your foods</small>
              </span>
            </button>
          ) : (
            <button className="action scan" onClick={() => nav.push(<ConnectSheet onSave={(u) => { nav.pop(); void connectSheet(u) }} />, { sheet: true })}>
              <Icon name="sync" size={20} />
              <span>
                <b>Connect your food sheet</b>
                <small>Paste the Google Sheet link once, foods load from it</small>
              </span>
            </button>
          )}
          <button className="action" onClick={() => nav.push(<QuickAdd date={date} meal={meal} />)}>
            <Icon name="bolt" size={18} />
            <b>Quick add</b>
          </button>
          <button className="action" onClick={() => nav.push(<FoodEditor onSaved={(f) => { nav.pop(); open(f) }} />)}>
            <Icon name="leaf" size={18} />
            <b>New food</b>
          </button>
        </div>

        <Segmented
          options={[
            { key: 'all', label: q ? 'All' : 'Recent' },
            { key: 'mine', label: 'Your foods' },
            { key: 'meals', label: 'Meals' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'all' && (
          <>
            {!q && !recent.length && !mine.length && <p className="hint">What you log shows up here, ready for one-tap adding.</p>}
            {!q && mine.some((f) => !f.lastUsed) && <FoodList title="Your foods" foods={mine.filter((f) => !f.lastUsed).sort((a, b) => a.name.localeCompare(b.name))} onPick={open} onQuick={quick} justAdded={justAdded} />}
            {q && myMatches.length > 0 && <FoodList title="Your foods" foods={myMatches.slice(0, 8)} onPick={open} onQuick={quick} justAdded={justAdded} />}
            {q && recipeMatches.length > 0 && <RecipeList recipes={recipeMatches.slice(0, 5)} onPick={openRecipe} />}
            {recentMatches.length > 0 && <FoodList title={q ? 'Recent' : 'Recently logged'} foods={recentMatches.slice(0, q ? 6 : 25)} onPick={open} onQuick={quick} justAdded={justAdded} />}
            {q.trim().length >= 2 && <FoodList title="Indian ingredients (IFCT)" foods={ifct.filter((f) => !recentMatches.some((r) => r.id === f.id) && !myMatches.some((r) => r.id === f.id))} onPick={open} onQuick={quick} justAdded={justAdded} empty="No match in IFCT." />}
            {q.trim().length >= 2 && !online && (
              <button className="ghost-btn wide" disabled={loading} onClick={searchOnline}>
                <Icon name="search" size={16} /> {loading ? 'Searching…' : 'Search packaged foods and USDA'}
              </button>
            )}
            {online && (
              <>
                {online.errors.map((e) => (
                  <p key={e} className="error">
                    {e}
                  </p>
                ))}
                <FoodList title="Packaged products" foods={online.off} onPick={open} onQuick={quick} justAdded={justAdded} empty="No packaged products found." />
                <FoodList title="USDA" foods={online.usda} onPick={open} onQuick={quick} justAdded={justAdded} empty="No USDA match." />
              </>
            )}
          </>
        )}
        {tab === 'mine' && (myMatches.length ? <FoodList foods={myMatches} onPick={open} onQuick={quick} justAdded={justAdded} /> : <p className="hint">Foods you create or scan land here.</p>)}
        {tab === 'meals' && (recipeMatches.length ? <RecipeList recipes={recipeMatches} onPick={openRecipe} /> : <p className="hint">No meals yet. Build one in the Foods tab, or tap Save as a meal under a logged meal.</p>)}
      </div>
      {added.length > 0 && (
        <div className="tray">
          <div className="tray-info">
            <b>
              {added.length} added, {fmt(addedKcal)} kcal
            </b>
            <span>{added.map((e) => e.name).join(', ')}</span>
          </div>
          <button className="tray-done" onClick={nav.pop}>
            Done
          </button>
        </div>
      )}
    </>
  )
}

function FoodList({ title, foods, onPick, onQuick, justAdded, empty }: { title?: string; foods: Food[]; onPick: (f: Food) => void; onQuick: (f: Food) => void; justAdded: string | null; empty?: string }) {
  return (
    <div className="list">
      {title && <h3 className="list-title">{title}</h3>}
      {!foods.length && empty && <p className="hint">{empty}</p>}
      {foods.map((f) => {
        const u = f.servings[0]
        return (
          <div key={f.id} className={`food-row${justAdded === f.id ? ' added' : ''}`}>
            <button className="row" onClick={() => onPick(f)}>
              <div className="row-main">
                <div className="row-title">
                  {f.name}
                  {f.category && <span className="cat-tag">{f.category}</span>}
                </div>
                <div className="row-sub">
                  <b>{fmt(u ? ((f.n.kcal ?? 0) * u.grams) / 100 : f.n.kcal)} kcal</b> {u ? `per ${u.label}` : 'per 100 g'}
                  {f.brand ? `, ${f.brand}` : ''}
                </div>
              </div>
            </button>
            <button className="quick-add" aria-label={`Add ${f.name}`} onClick={() => onQuick(f)}>
              <Icon name={justAdded === f.id ? 'check' : 'plus'} size={18} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

function RecipeList({ recipes, onPick }: { recipes: Recipe[]; onPick: (r: Recipe) => void }) {
  return (
    <div className="list">
      <h3 className="list-title">Meals</h3>
      {recipes.map((r) => (
        <button key={r.id} className="row" onClick={() => onPick(r)}>
          <div className="row-main">
            <div className="row-title">{r.name}</div>
            <div className="row-sub">
              {r.items.length} ingredient{r.items.length === 1 ? '' : 's'}, makes {r.servings}
            </div>
          </div>
          <Icon name="chevron-right" size={18} />
        </button>
      ))}
    </div>
  )
}

function QuickAdd({ date, meal: initial }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const [name, setName] = useState('')
  const [n, setN] = useState<Nutrients>({})
  const [meal, setMeal] = useState<MealSlot>(initial)
  async function add() {
    const per = withKcal(n)
    if (!per.kcal) return toast('Enter calories or macros')
    await save(db.entries, {
      id: uid(),
      date,
      meal,
      name: name.trim() || 'Quick add',
      source: 'quick',
      amount: 1,
      unit: 'serving',
      gramsPerUnit: null,
      per,
      createdAt: Date.now(),
      updatedAt: 0,
    })
    toast('Added')
    nav.pop()
  }
  return (
    <>
      <PanelHeader title="Quick add" />
      <div className="panel-body">
        <label className="field">
          <span>What was it? (optional)</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Office canteen thali" />
        </label>
        <NutrientForm value={n} onChange={setN} />
        <div className="field">
          <span>Meal</span>
          <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
        </div>
        <button className="primary-btn" onClick={add}>
          Add to diary
        </button>
      </div>
    </>
  )
}

function ConnectSheet({ onSave }: { onSave: (url: string) => void }) {
  const [url, setUrl] = useState('')
  const ok = /docs\.google\.com\/spreadsheets\/d\//.test(url)
  return (
    <div className="panel-body">
      <h2>Connect your food sheet</h2>
      <p className="hint">In Google Sheets tap Share, set General access to Anyone with the link (Viewer), copy the link and paste it here.</p>
      <label className="field">
        <span>Sheet link</span>
        <input className="input" placeholder="https://docs.google.com/spreadsheets/d/…" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </label>
      <button className="primary-btn" disabled={!ok} onClick={() => onSave(url)}>
        Connect and load foods
      </button>
    </div>
  )
}
