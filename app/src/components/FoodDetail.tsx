import { useState } from 'react'
import { db, MEAL_SLOTS, save, uid, type Entry, type Food, type MealSlot } from '../lib/db'
import { fmt, NUTRIENTS, scale, type Nutrients } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { Icon, NumberInput, Segmented, toast, useCountUp, useNav } from './ui'

export function MacroPreview({ n }: { n: Nutrients }) {
  const kcal = useCountUp(n.kcal ?? 0, 250)
  return (
    <div className="macro-preview">
      <div className="mp-kcal">
        <b>{fmt(kcal)}</b>
        <span>kcal</span>
      </div>
      <div className="p">
        <b>{fmt(n.protein)}</b>
        <span>protein</span>
      </div>
      <div className="c">
        <b>{fmt(n.carbs)}</b>
        <span>carbs</span>
      </div>
      <div className="f">
        <b>{fmt(n.fat)}</b>
        <span>fat</span>
      </div>
    </div>
  )
}

export function NutrientTable({ n, title = 'Nutrition' }: { n: Nutrients; title?: string }) {
  const rows = NUTRIENTS.filter((d) => d.key !== 'kcal' && n[d.key] != null)
  if (!rows.length) return null
  return (
    <details className="ntable">
      <summary>{title}</summary>
      {rows.map((d) => (
        <div key={d.key} className="ntable-row">
          <span>{d.label}</span>
          <span className="num">{fmt(n[d.key], d.unit)}</span>
        </div>
      ))}
    </details>
  )
}

export interface Unit {
  label: string
  grams: number
}

/** Amount field with steppers and one-tap presets that fit the unit. */
export function AmountPicker({ amount, setAmount, units, unitIdx, setUnitIdx }: { amount: number | undefined; setAmount: (v: number | undefined) => void; units: Unit[] | null; unitIdx: number; setUnitIdx: (i: number) => void }) {
  const unit = units?.[unitIdx]
  const isG = !units || unit?.label === 'g'
  const stepBy = isG && units ? 10 : 0.5
  const presets = isG && units ? [50, 100, 150, 200, 250] : [0.5, 1, 1.5, 2, 3]
  const step = (d: number) => setAmount(Math.max(0, Math.round(((amount ?? 0) + d) * 100) / 100))
  return (
    <div className="amount">
      <div className="amount-main">
        <button className="step" aria-label="Less" onClick={() => step(-stepBy)}>
          –
        </button>
        <NumberInput value={amount} onChange={setAmount} className="amount-input" />
        <button className="step" aria-label="More" onClick={() => step(stepBy)}>
          +
        </button>
      </div>
      {units && units.length > 1 && (
        <div className="unit-chips">
          {units.map((u, i) => (
            <button
              key={i}
              className={i === unitIdx ? 'on' : ''}
              onClick={() => {
                if (i === unitIdx) return
                // Keep the same weight when switching unit.
                const grams = (amount ?? 0) * units[unitIdx].grams
                setUnitIdx(i)
                setAmount(Math.round((grams / u.grams) * 10) / 10 || (u.label === 'g' ? 100 : 1))
              }}
            >
              {u.label === 'g' ? 'grams' : u.label}
              {u.label !== 'g' && <small>{fmt(u.grams)} g</small>}
            </button>
          ))}
        </div>
      )}
      <div className="presets">
        {presets.map((p) => (
          <button key={p} className={amount === p ? 'on' : ''} onClick={() => setAmount(p)}>
            {p === 0.5 ? '½' : p === 1.5 ? '1½' : p}
            {isG && units ? ' g' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}

export function defaultUnit(food: Food): Unit {
  return food.servings[0] ? { label: food.servings[0].label, grams: food.servings[0].grams } : { label: 'g', grams: 1 }
}

export async function logFood(food: Food, date: string, meal: MealSlot, amount: number, unit: Unit) {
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
  // Remember the food for Recent, saving search results locally.
  const existing = await db.foods.get(food.id)
  await save(db.foods, { ...(existing ?? food), lastUsed: Date.now(), lastAmount: amount, lastUnit: unit.label })
  return entry
}

/** Portion sheet: pick an amount and add, without leaving search. */
export function FoodDetail({ food, date, meal: initialMeal }: { food: Food; date: string; meal: MealSlot }) {
  const nav = useNav()
  const units: Unit[] = [...food.servings.map((s) => ({ label: s.label, grams: s.grams })), { label: 'g', grams: 1 }]
  const lastIdx = food.lastUnit ? units.findIndex((u) => u.label === food.lastUnit) : -1
  const [unitIdx, setUnitIdx] = useState(lastIdx >= 0 ? lastIdx : 0)
  const unit = units[unitIdx]
  const [amount, setAmount] = useState<number | undefined>(lastIdx >= 0 && food.lastAmount ? food.lastAmount : unit.label === 'g' ? 100 : 1)
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const grams = (amount ?? 0) * unit.grams
  const total = scale(food.n, grams / 100)

  async function add() {
    if (!amount || amount <= 0) return
    await logFood(food, date, meal, amount, unit)
    toast(`Added to ${MEAL_SLOTS.find((m) => m.key === meal)!.label.toLowerCase()}`)
    nav.pop()
  }

  async function keep() {
    await save(db.foods, { ...food, id: food.mine ? food.id : uid(), mine: true })
    toast('Saved to your foods')
  }

  return (
    <div className="sheet-body">
      <div className="sheet-title">
        <div>
          <h2>{food.name}</h2>
          {(food.brand || food.category) && <p>{[food.brand, food.category].filter(Boolean).join(', ')}</p>}
        </div>
        {food.mine ? (
          <button className="icon-btn" aria-label="Edit food" onClick={() => nav.push(<FoodEditor food={food} />)}>
            <Icon name="edit" size={18} />
          </button>
        ) : (
          <button className="icon-btn" aria-label="Save to your foods" onClick={keep}>
            <Icon name="bookmark" size={18} />
          </button>
        )}
      </div>
      <MacroPreview n={total} />
      <AmountPicker amount={amount} setAmount={setAmount} units={units} unitIdx={unitIdx} setUnitIdx={setUnitIdx} />
      <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
      <button className="primary-btn" onClick={add} disabled={!amount}>
        Add {unit.label === 'g' ? `${fmt(grams)} g` : `${fmt(amount)} × ${unit.label}`}
      </button>
      <NutrientTable n={total} title={`Full nutrition for ${fmt(grams)} g`} />
    </div>
  )
}
