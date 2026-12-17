import { useState } from 'react'
import { db, save, softDelete, uid, type Food, type Serving } from '../lib/db'
import { NUTRIENTS, scale, withKcal, type NutrientKey, type Nutrients } from '../lib/nutrients'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

const MAIN: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat']

export function NutrientForm({ value, onChange, openMore = false }: { value: Nutrients; onChange: (n: Nutrients) => void; openMore?: boolean }) {
  const [more, setMore] = useState(openMore)
  const set = (k: NutrientKey, v: number | undefined) => {
    const next = { ...value }
    if (v == null) delete next[k]
    else next[k] = v
    onChange(next)
  }
  const extra = NUTRIENTS.filter((d) => !MAIN.includes(d.key))
  return (
    <div className="nform">
      <div className="nform-main">
        {MAIN.map((k) => {
          const d = NUTRIENTS.find((x) => x.key === k)!
          return (
            <label key={k} className={`nfield ${k}`}>
              <span>{d.label}</span>
              <div className="nfield-input">
                <NumberInput value={value[k]} onChange={(v) => set(k, v)} placeholder="0" />
                <em>{d.unit}</em>
              </div>
            </label>
          )
        })}
      </div>
      <button className="link-btn small" onClick={() => setMore(!more)}>
        {more ? 'Hide' : 'Add'} fibre, sugar, vitamins and minerals
      </button>
      {more && (
        <div className="nform-more">
          {extra.map((d) => (
            <label key={d.key} className="nline">
              <span>{d.label}</span>
              <NumberInput value={value[d.key]} onChange={(v) => set(d.key, v)} placeholder="–" />
              <em>{d.unit}</em>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

export function ServingsEditor({ servings, onChange }: { servings: Serving[]; onChange: (s: Serving[]) => void }) {
  return (
    <div className="servings">
      {servings.map((s, i) => (
        <div key={i} className="serving-row">
          <input className="input" value={s.label} placeholder="e.g. 1 katori" onChange={(e) => onChange(servings.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <NumberInput value={s.grams} onChange={(v) => onChange(servings.map((x, j) => (j === i ? { ...x, grams: v ?? 0 } : x)))} placeholder="g" />
          <em>g</em>
          <button className="icon-btn" aria-label="Remove serving" onClick={() => onChange(servings.filter((_, j) => j !== i))}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
      <button className="ghost-btn" onClick={() => onChange([...servings, { label: '', grams: 0 }])}>
        <Icon name="plus" size={16} /> Add a serving size
      </button>
    </div>
  )
}

export function FoodEditor({ food, onSaved }: { food?: Food; onSaved?: (f: Food) => void }) {
  const nav = useNav()
  const [name, setName] = useState(food?.name ?? '')
  const [brand, setBrand] = useState(food?.brand ?? '')
  const [basis, setBasis] = useState<'100g' | 'serving'>('100g')
  const [servingG, setServingG] = useState<number | undefined>(food?.servings[0]?.grams)
  const [values, setValues] = useState<Nutrients>(food?.n ?? {})
  const [servings, setServings] = useState<Serving[]>(food?.servings ?? [])
  const [error, setError] = useState('')

  function switchBasis(b: '100g' | 'serving') {
    if (b === basis) return
    if (servingG && servingG > 0) setValues(scale(values, b === 'serving' ? servingG / 100 : 100 / servingG))
    setBasis(b)
  }

  async function submit() {
    if (!name.trim()) return setError('Give the food a name.')
    if (basis === 'serving' && !(servingG && servingG > 0)) return setError('Enter the serving size in grams.')
    const per100 = withKcal(basis === 'serving' ? scale(values, 100 / servingG!) : values)
    if (per100.kcal == null) return setError('Enter at least calories or macros.')
    let sv = servings.filter((s) => s.label.trim() && s.grams > 0)
    if (basis === 'serving' && !sv.some((s) => s.grams === servingG)) sv = [{ label: '1 serving', grams: servingG! }, ...sv]
    const rec: Food = {
      id: food?.id ?? uid(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: food?.source ?? 'custom',
      n: per100,
      servings: sv,
      mine: true,
      lastUsed: food?.lastUsed,
      updatedAt: 0,
    }
    const saved = await save(db.foods, rec)
    toast(food ? 'Food updated' : 'Food created')
    if (onSaved) onSaved(saved)
    else nav.pop()
  }

  async function remove() {
    if (!food) return
    await softDelete(db.foods, food.id)
    toast('Food deleted')
    nav.popAll()
  }

  return (
    <>
      <PanelHeader title={food ? 'Edit food' : 'Create food'} right={<button className="link-btn strong" onClick={submit}>Save</button>} />
      <div className="panel-body">
        <label className="field">
          <span>Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mom's rajma" autoFocus={!food} />
        </label>
        <label className="field">
          <span>Brand or note (optional)</span>
          <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Amul" />
        </label>
        <div className="field">
          <span>Values are</span>
          <Segmented
            options={[
              { key: '100g', label: 'Per 100 g' },
              { key: 'serving', label: 'Per serving' },
            ]}
            value={basis}
            onChange={switchBasis}
          />
        </div>
        {basis === 'serving' && (
          <label className="field">
            <span>Serving size</span>
            <div className="nfield-input">
              <NumberInput value={servingG} onChange={setServingG} placeholder="grams" />
              <em>g</em>
            </div>
          </label>
        )}
        <NutrientForm value={values} onChange={setValues} />
        <div className="field">
          <span>Serving sizes</span>
          <ServingsEditor servings={servings} onChange={setServings} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="primary-btn" onClick={submit}>
          {food ? 'Save changes' : 'Create food'}
        </button>
        {food && (
          <button className="danger-btn" onClick={remove}>
            Delete food
          </button>
        )}
      </div>
    </>
  )
}
