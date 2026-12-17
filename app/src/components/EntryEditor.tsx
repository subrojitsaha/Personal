import { useState } from 'react'
import { db, MEAL_SLOTS, save, type Entry, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import { AmountPicker, MacroPreview, NutrientTable, type Unit } from './FoodDetail'
import { Segmented, toast, useNav } from './ui'

export function EntryEditor({ entry }: { entry: Entry }) {
  const nav = useNav()
  const [amount, setAmount] = useState<number | undefined>(entry.amount)
  const [meal, setMeal] = useState<MealSlot>(entry.meal)
  const units: Unit[] | null = entry.per100
    ? [...(entry.servings ?? []).map((s) => ({ label: s.label, grams: s.grams })), { label: 'g', grams: 1 }]
    : null
  const [unitIdx, setUnitIdx] = useState(() => {
    if (!units) return 0
    const i = units.findIndex((u) => u.label === entry.unit)
    return i < 0 ? units.length - 1 : i
  })
  const unit = units?.[unitIdx]
  const per = unit && entry.per100 ? scale(entry.per100, unit.grams / 100) : entry.per
  const total = scale(per, amount ?? 0)

  async function update() {
    if (!amount || amount <= 0) return
    await save(db.entries, { ...entry, meal, amount, unit: unit ? unit.label : entry.unit, gramsPerUnit: unit ? unit.grams : entry.gramsPerUnit, per })
    toast('Updated')
    nav.pop()
  }

  async function remove() {
    await save(db.entries, { ...entry, deleted: true })
    toast(`Removed ${entry.name}`, { label: 'Undo', run: () => void save(db.entries, { ...entry, deleted: false }) })
    nav.pop()
  }

  return (
    <div className="sheet-body">
      <div className="sheet-title">
        <div>
          <h2>{entry.name}</h2>
          {entry.sub && <p>{entry.sub}</p>}
        </div>
      </div>
      <MacroPreview n={total} />
      <AmountPicker amount={amount} setAmount={setAmount} units={units} unitIdx={unitIdx} setUnitIdx={setUnitIdx} />
      {!units && <p className="muted small">Amount in {entry.unit}s</p>}
      <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
      <button className="primary-btn" onClick={update}>
        Save changes
      </button>
      <button className="danger-btn" onClick={remove}>
        Remove from diary
      </button>
      <NutrientTable n={total} />
    </div>
  )
}
