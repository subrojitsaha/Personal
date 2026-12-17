import { useState } from 'react'
import { db, MEAL_SLOTS, save, softDelete, type Entry, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import { MacroPreview } from './FoodDetail'
import { NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export function EntryEditor({ entry }: { entry: Entry }) {
  const nav = useNav()
  const [amount, setAmount] = useState<number | undefined>(entry.amount)
  const [meal, setMeal] = useState<MealSlot>(entry.meal)
  const units = entry.per100
    ? [{ label: 'g', grams: 1 }, ...(entry.servings ?? []).map((s) => ({ label: s.label, grams: s.grams }))]
    : null
  const [unitIdx, setUnitIdx] = useState(() => {
    if (!units) return 0
    const i = units.findIndex((u) => u.label === entry.unit)
    return i < 0 ? 0 : i
  })
  const unit = units?.[unitIdx]
  const per = unit && entry.per100 ? scale(entry.per100, unit.grams / 100) : entry.per
  const total = scale(per, amount ?? 0)

  async function update() {
    if (!amount || amount <= 0) return
    await save(db.entries, {
      ...entry,
      meal,
      amount,
      unit: unit ? unit.label : entry.unit,
      gramsPerUnit: unit ? unit.grams : entry.gramsPerUnit,
      per,
    })
    nav.pop()
  }

  async function remove() {
    await softDelete(db.entries, entry.id)
    toast('Removed')
    nav.pop()
  }

  return (
    <>
      <PanelHeader title="Edit entry" />
      <div className="panel-body">
        <h2 className="detail-title">{entry.name}</h2>
        {entry.sub && <p className="muted">{entry.sub}</p>}
        <MacroPreview n={total} />
        <label className="field">
          <span>Amount</span>
          <div className="amount-row">
            <NumberInput value={amount} onChange={setAmount} />
            {units ? (
              <select className="input" value={unitIdx} onChange={(e) => setUnitIdx(Number(e.target.value))}>
                {units.map((u, i) => (
                  <option key={i} value={i}>
                    {u.label === 'g' ? 'grams' : `${u.label} (${u.grams} g)`}
                  </option>
                ))}
              </select>
            ) : (
              <span className="unit-tag">{entry.unit}</span>
            )}
          </div>
        </label>
        <div className="field">
          <span>Meal</span>
          <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
        </div>
        <button className="primary-btn" onClick={update}>
          Save changes
        </button>
        <button className="danger-btn" onClick={remove}>
          Remove from diary
        </button>
      </div>
    </>
  )
}
