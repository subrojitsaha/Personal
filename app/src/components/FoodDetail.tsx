import { useState } from 'react'
import { db, MEAL_SLOTS, save, uid, type Entry, type Food, type MealSlot } from '../lib/db'
import { fmt, NUTRIENTS, scale, type Nutrients } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export function MacroPreview({ n }: { n: Nutrients }) {
  return (
    <div className="macro-preview">
      <div>
        <b className="num">{fmt(n.kcal)}</b>
        <span>kcal</span>
      </div>
      <div style={{ color: 'var(--protein)' }}>
        <b className="num">{fmt(n.protein)}</b>
        <span>protein</span>
      </div>
      <div style={{ color: 'var(--carbs)' }}>
        <b className="num">{fmt(n.carbs)}</b>
        <span>carbs</span>
      </div>
      <div style={{ color: 'var(--fat)' }}>
        <b className="num">{fmt(n.fat)}</b>
        <span>fat</span>
      </div>
    </div>
  )
}

export function NutrientTable({ n, title = 'Nutrition' }: { n: Nutrients; title?: string }) {
  const rows = NUTRIENTS.filter((d) => d.key !== 'kcal' && n[d.key] != null)
  if (!rows.length) return null
  return (
    <div className="ntable">
      <h3>{title}</h3>
      {rows.map((d) => (
        <div key={d.key} className={`ntable-row ${d.group}`}>
          <span>{d.label}</span>
          <span className="num">{fmt(n[d.key], d.unit)}</span>
        </div>
      ))}
    </div>
  )
}

export async function logFood(food: Food, date: string, meal: MealSlot, amount: number, unit: { label: string; grams: number }) {
  const entry: Entry = {
    id: uid(),
    date,
    meal,
    name: food.name,
    sub: food.brand,
    source: food.source,
    refId: food.id,
    amount,
    unit: unit.label,
    gramsPerUnit: unit.grams,
    per: scale(food.n, unit.grams / 100),
    per100: food.n,
    servings: food.servings,
    createdAt: Date.now(),
    updatedAt: 0,
  }
  await save(db.entries, entry)
  // Remember the food for "Recent", saving search results locally.
  const existing = await db.foods.get(food.id)
  await save(db.foods, { ...(existing ?? food), lastUsed: Date.now() })
}

export function FoodDetail({ food, date, meal: initialMeal }: { food: Food; date: string; meal: MealSlot }) {
  const nav = useNav()
  const units = [...food.servings.map((s) => ({ label: s.label, grams: s.grams })), { label: 'g', grams: 1 }]
  const [unitIdx, setUnitIdx] = useState(0)
  const unit = units[unitIdx]
  const [amount, setAmount] = useState<number | undefined>(unit.label === 'g' ? 100 : 1)
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const grams = (amount ?? 0) * unit.grams
  const total = scale(food.n, grams / 100)

  async function add() {
    if (!amount || amount <= 0) return
    await logFood(food, date, meal, amount, unit)
    toast(`Added to ${MEAL_SLOTS.find((m) => m.key === meal)!.label}`)
    nav.popAll()
  }

  async function keep() {
    await save(db.foods, { ...food, id: food.mine ? food.id : uid(), mine: true, source: food.source })
    toast('Saved to My foods')
  }

  return (
    <>
      <PanelHeader
        title="Add food"
        right={
          food.mine ? (
            <button className="link-btn" onClick={() => nav.push(<FoodEditor food={food} />)}>
              <Icon name="edit" size={18} />
            </button>
          ) : null
        }
      />
      <div className="panel-body">
        <h2 className="detail-title">{food.name}</h2>
        {food.brand && <p className="muted">{food.brand}</p>}
        <MacroPreview n={total} />
        <label className="field">
          <span>Amount</span>
          <div className="amount-row">
            <NumberInput value={amount} onChange={setAmount} autoFocus />
            <select
              className="input"
              value={unitIdx}
              onChange={(e) => {
                const i = Number(e.target.value)
                setUnitIdx(i)
                setAmount(units[i].label === 'g' ? 100 : 1)
              }}
            >
              {units.map((u, i) => (
                <option key={i} value={i}>
                  {u.label === 'g' ? 'grams' : `${u.label} (${u.grams} g)`}
                </option>
              ))}
            </select>
          </div>
          {unit.label !== 'g' && <small className="muted">{fmt(grams)} g</small>}
        </label>
        <div className="field">
          <span>Meal</span>
          <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
        </div>
        <button className="primary-btn" onClick={add}>
          Add to diary
        </button>
        {!food.mine && (
          <button className="ghost-btn wide" onClick={keep}>
            Save to My foods
          </button>
        )}
        <NutrientTable n={total} title={`Nutrition for ${fmt(grams)} g`} />
      </div>
    </>
  )
}
