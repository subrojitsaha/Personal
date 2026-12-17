import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { db, getSetting, MEAL_SLOTS, save, uid, type Food, type MealSlot, type Recipe } from '../lib/db'
import { fmt, withKcal, type Nutrients } from '../lib/nutrients'
import { matchScore, searchIfct, searchOFF, searchUSDA } from '../lib/search'
import { FoodDetail } from './FoodDetail'
import { FoodEditor, NutrientForm } from './FoodEditor'
import { LabelScan } from './LabelScan'
import { RecipeLog } from './RecipeLog'
import { Icon, PanelHeader, Segmented, toast, useNav } from './ui'

type Tab = 'all' | 'mine' | 'meals'

export function AddFood({ date, meal }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const label = MEAL_SLOTS.find((m) => m.key === meal)!.label
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [ifct, setIfct] = useState<Food[]>([])
  const [online, setOnline] = useState<{ off: Food[]; usda: Food[]; errors: string[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const abort = useRef<AbortController | null>(null)

  const foods = useLiveQuery(() => db.foods.filter((f) => !f.deleted).toArray(), []) ?? []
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

  const filter = <T extends { name: string }>(list: T[]) =>
    q.trim() ? list.map((x) => ({ x, s: matchScore(x.name, q) })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).map((y) => y.x) : list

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

  const open = (f: Food) => nav.push(<FoodDetail food={f} date={date} meal={meal} />)
  const openRecipe = (r: Recipe) => nav.push(<RecipeLog recipe={r} date={date} meal={meal} />)

  const myMatches = filter(mine)
  const recipeMatches = filter(recipes)
  const recentMatches = q.trim() ? filter(recent.filter((f) => !f.mine)) : recent

  return (
    <>
      <PanelHeader title={`Add to ${label}`} />
      <div className="panel-body tight">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            void searchOnline()
          }}
        >
          <Icon name="search" size={18} />
          <input autoFocus placeholder="Search dal, paneer, oats…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          {q && (
            <button type="button" className="icon-btn" aria-label="Clear" onClick={() => setQ('')}>
              <Icon name="close" size={16} />
            </button>
          )}
        </form>

        <div className="tiles">
          <button className="tile accent" onClick={() => nav.push(<LabelScan date={date} meal={meal} />)}>
            <Icon name="camera" />
            <span>Scan label</span>
          </button>
          <button className="tile" onClick={() => nav.push(<QuickAdd date={date} meal={meal} />)}>
            <Icon name="bolt" />
            <span>Quick add</span>
          </button>
          <button className="tile" onClick={() => nav.push(<FoodEditor onSaved={(f) => { nav.pop(); open(f) }} />)}>
            <Icon name="leaf" />
            <span>Create food</span>
          </button>
        </div>

        <Segmented
          options={[
            { key: 'all', label: q ? 'All' : 'Recent' },
            { key: 'mine', label: 'My foods' },
            { key: 'meals', label: 'My meals' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'all' && (
          <>
            {!q && !recent.length && <p className="hint">Foods you log show up here. Search above, or scan a label.</p>}
            {q && myMatches.length > 0 && <FoodList title="My foods" foods={myMatches.slice(0, 8)} onPick={open} />}
            {q && recipeMatches.length > 0 && <RecipeList recipes={recipeMatches.slice(0, 5)} onPick={openRecipe} />}
            {recentMatches.length > 0 && <FoodList title={q ? 'Recent' : 'Recently logged'} foods={recentMatches.slice(0, q ? 6 : 25)} onPick={open} />}
            {q.trim().length >= 2 && <FoodList title="Indian foods (IFCT 2017, raw ingredients)" foods={ifct} onPick={open} empty="No match in IFCT." />}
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
                <FoodList title="Packaged (Open Food Facts)" foods={online.off} onPick={open} empty="No packaged products found." />
                <FoodList title="Generic (USDA)" foods={online.usda} onPick={open} empty="No USDA match." />
              </>
            )}
          </>
        )}
        {tab === 'mine' && (myMatches.length ? <FoodList foods={myMatches} onPick={open} /> : <p className="hint">No custom foods yet. Tap Create food or Scan label.</p>)}
        {tab === 'meals' && (recipeMatches.length ? <RecipeList recipes={recipeMatches} onPick={openRecipe} /> : <p className="hint">No meals yet. Build one in the Foods tab, or use Save as meal on a logged meal.</p>)}
      </div>
    </>
  )
}

function FoodList({ title, foods, onPick, empty }: { title?: string; foods: Food[]; onPick: (f: Food) => void; empty?: string }) {
  return (
    <div className="list">
      {title && <h3 className="list-title">{title}</h3>}
      {!foods.length && empty && <p className="hint">{empty}</p>}
      {foods.map((f) => (
        <button key={f.id} className="row" onClick={() => onPick(f)}>
          <div className="row-main">
            <div className="row-title">{f.name}</div>
            <div className="row-sub">
              {f.brand ? `${f.brand} · ` : ''}
              {f.servings[0] ? `${f.servings[0].label}` : '100 g'}
            </div>
          </div>
          <div className="row-side">
            <div className="num">{fmt(f.servings[0] ? ((f.n.kcal ?? 0) * f.servings[0].grams) / 100 : f.n.kcal)}</div>
            <div className="pcf">kcal</div>
          </div>
        </button>
      ))}
    </div>
  )
}

function RecipeList({ recipes, onPick }: { recipes: Recipe[]; onPick: (r: Recipe) => void }) {
  return (
    <div className="list">
      <h3 className="list-title">My meals</h3>
      {recipes.map((r) => (
        <button key={r.id} className="row" onClick={() => onPick(r)}>
          <div className="row-main">
            <div className="row-title">{r.name}</div>
            <div className="row-sub">
              {r.items.length} item{r.items.length === 1 ? '' : 's'} · {r.servings} serving{r.servings === 1 ? '' : 's'}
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
    nav.popAll()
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
