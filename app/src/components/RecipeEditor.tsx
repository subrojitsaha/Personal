import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, recipeGrams, recipeTotal, save, softDelete, type Food, type Recipe, type RecipeItem } from '../lib/db'
import { fmt, scale } from '../lib/nutrients'
import { matchScore, searchIfct } from '../lib/search'
import { MacroPreview } from './FoodDetail'
import { Icon, NumberInput, PanelHeader, toast, useNav } from './ui'

export function RecipeEditor({ recipe, isNew }: { recipe: Recipe; isNew?: boolean }) {
  const nav = useNav()
  const [name, setName] = useState(recipe.name)
  const [servings, setServings] = useState<number | undefined>(recipe.servings)
  const [cooked, setCooked] = useState<number | undefined>(recipe.cookedGrams)
  const [items, setItems] = useState<RecipeItem[]>(recipe.items)
  const total = recipeTotal({ items })
  const perServing = scale(total, 1 / (servings || 1))

  async function submit() {
    if (!name.trim()) return toast('Give the meal a name')
    if (!items.length) return toast('Add at least one item')
    await save(db.recipes, { ...recipe, name: name.trim(), servings: servings || 1, cookedGrams: cooked || undefined, items })
    toast(isNew ? 'Saved to My meals' : 'Meal updated')
    nav.pop()
  }

  async function remove() {
    await softDelete(db.recipes, recipe.id)
    toast('Meal deleted')
    nav.popAll()
  }

  return (
    <>
      <PanelHeader title={isNew ? 'New meal' : 'Edit meal'} right={<button className="link-btn strong" onClick={submit}>Save</button>} />
      <div className="panel-body">
        <label className="field">
          <span>Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Poha with peanuts" />
        </label>
        <div className="two">
          <label className="field">
            <span>Makes servings</span>
            <NumberInput value={servings} onChange={setServings} />
          </label>
          <label className="field">
            <span>Cooked weight (g)</span>
            <NumberInput value={cooked} onChange={setCooked} placeholder={`${fmt(recipeGrams({ items }))} raw`} />
          </label>
        </div>
        <p className="muted small">Per serving</p>
        <MacroPreview n={perServing} />
        <div className="list">
          <h3 className="list-title">Ingredients</h3>
          {items.map((it, i) => (
            <div key={i} className="row static">
              <div className="row-main">
                <div className="row-title">{it.name}</div>
                <div className="row-sub">{fmt(((it.n.kcal ?? 0) * it.grams) / 100)} kcal</div>
              </div>
              <div className="inline-grams">
                <NumberInput value={it.grams} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, grams: v ?? 0 } : x)))} />
                <em>g</em>
              </div>
              <button className="icon-btn" aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          <button className="ghost-btn wide" onClick={() => nav.push(<IngredientPicker onPick={(it) => setItems((s) => [...s, it])} />)}>
            <Icon name="plus" size={16} /> Add ingredient
          </button>
        </div>
        <button className="primary-btn" onClick={submit}>
          Save meal
        </button>
        {!isNew && (
          <button className="danger-btn" onClick={remove}>
            Delete meal
          </button>
        )}
      </div>
    </>
  )
}

function IngredientPicker({ onPick }: { onPick: (it: RecipeItem) => void }) {
  const nav = useNav()
  const [q, setQ] = useState('')
  const [ifct, setIfct] = useState<Food[]>([])
  const [picked, setPicked] = useState<Food | null>(null)
  const [grams, setGrams] = useState<number | undefined>(100)
  const foods = useLiveQuery(() => db.foods.filter((f) => !f.deleted && !f.hidden && (f.mine || !!f.lastUsed)).toArray(), []) ?? []
  useEffect(() => {
    if (q.trim().length < 2) return setIfct([])
    let live = true
    void searchIfct(q, 20).then((r) => live && setIfct(r))
    return () => {
      live = false
    }
  }, [q])
  const local = q.trim() ? foods.filter((f) => matchScore(f.name, q) > 0) : foods.slice(0, 20)

  if (picked)
    return (
      <>
        <PanelHeader title="Amount" onBack={() => setPicked(null)} />
        <div className="panel-body">
          <h2 className="detail-title">{picked.name}</h2>
          <MacroPreview n={scale(picked.n, (grams ?? 0) / 100)} />
          <label className="field">
            <span>Grams in the whole meal</span>
            <NumberInput value={grams} onChange={setGrams} autoFocus />
          </label>
          {picked.servings.map((s) => (
            <button key={s.label} className="ghost-btn" onClick={() => setGrams(s.grams)}>
              {s.label} = {s.grams} g
            </button>
          ))}
          <button
            className="primary-btn"
            onClick={() => {
              if (!grams) return
              onPick({ foodId: picked.id, name: picked.name, grams, n: picked.n })
              nav.pop()
            }}
          >
            Add ingredient
          </button>
        </div>
      </>
    )

  return (
    <>
      <PanelHeader title="Add ingredient" />
      <div className="panel-body tight">
        <div className="search">
          <Icon name="search" size={18} />
          <input autoFocus placeholder="Search my foods and IFCT" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="list">
          {[...local, ...ifct].map((f) => (
            <button key={f.id} className="row" onClick={() => setPicked(f)}>
              <div className="row-main">
                <div className="row-title">{f.name}</div>
                <div className="row-sub">{f.brand ?? (f.mine ? 'My food' : '')}</div>
              </div>
              <div className="row-side">
                <div className="num">{fmt(f.n.kcal)}</div>
                <div className="pcf">per 100 g</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
