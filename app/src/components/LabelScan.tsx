import { useEffect, useRef, useState } from 'react'
import { db, getSetting, MEAL_SLOTS, save, setSetting, uid, type Food, type MealSlot } from '../lib/db'
import type { LabelReading } from '../lib/label'
import { NUTRIENTS, scale, withKcal, type Nutrients } from '../lib/nutrients'
import { MacroPreview } from './FoodDetail'
import { logFood } from './FoodDetail'
import { NutrientForm } from './FoodEditor'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

type Step = { s: 'start' } | { s: 'reading'; preview: string } | { s: 'confirm'; preview?: string; reading?: LabelReading } | { s: 'error'; preview?: string; message: string }

export function LabelScan({ date, meal: initialMeal }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [keyDraft, setKeyDraft] = useState('')
  const [step, setStep] = useState<Step>({ s: 'start' })
  const fileRef = useRef<HTMLInputElement>(null)

  // Confirm form state
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [per100, setPer100] = useState<Nutrients>({})
  const [servingG, setServingG] = useState<number | undefined>()
  const [needsServing, setNeedsServing] = useState(false)
  const [servingVals, setServingVals] = useState<Nutrients>({})
  const [grams, setGrams] = useState<number | undefined>()
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const [keep, setKeep] = useState(true)

  useEffect(() => {
    void getSetting<string>('anthropicKey', '').then(setApiKey)
  }, [])

  async function onFile(file: File | undefined) {
    if (!file || !apiKey) return
    try {
      // The AI client is large, so load it only when a photo is taken.
      const { prepareImage, readingPer100, readLabel } = await import('../lib/label')
      const img = await prepareImage(file)
      setStep({ s: 'reading', preview: img.previewUrl })
      const r = await readLabel(apiKey, img)
      if (!r.is_nutrition_label) {
        setStep({ s: 'error', preview: img.previewUrl, message: "That doesn't look like a nutrition label. Try again with the table in frame and in focus." })
        return
      }
      setName(r.product_name ?? '')
      setBrand(r.brand ?? '')
      setServingG(r.serving_size_g ?? undefined)
      const p100 = readingPer100(r)
      if (p100) {
        setPer100(p100)
        setNeedsServing(false)
      } else {
        // Per-serving label without a gram weight: ask for it.
        setNeedsServing(true)
        setServingVals(readingPer100({ ...r, basis: 'per_100g' })!)
      }
      setStep({ s: 'confirm', preview: img.previewUrl, reading: r })
    } catch (e) {
      setStep({ s: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const effective100 = withKcal(needsServing ? (servingG ? scale(servingVals, 100 / servingG) : {}) : per100)
  const eaten = scale(effective100, (grams ?? 0) / 100)

  async function confirm() {
    if (!grams || grams <= 0) return toast('Enter how many grams you ate')
    if (effective100.kcal == null) return toast(needsServing ? 'Enter the serving size in grams' : 'Calories are missing')
    const food: Food = {
      id: uid(),
      name: name.trim() || 'Scanned food',
      brand: brand.trim() || undefined,
      source: 'label',
      n: effective100,
      servings: servingG ? [{ label: '1 serving', grams: servingG }] : [],
      mine: keep,
      updatedAt: 0,
    }
    if (keep) await save(db.foods, food)
    await logFood(food, date, meal, grams, { label: 'g', grams: 1 })
    toast(`Logged ${grams} g to ${MEAL_SLOTS.find((m) => m.key === meal)!.label}`)
    nav.pop()
  }

  if (apiKey === null) return null

  return (
    <>
      <PanelHeader title="Scan label" />
      <div className="panel-body">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onFile(e.target.files?.[0])} />

        {step.s === 'start' && !apiKey && (
          <div className="card soft">
            <h3>Connect AI label reading</h3>
            <p className="muted">
              Label reading uses Claude. Paste an Anthropic API key from console.anthropic.com. It is stored only on this phone, and each scan costs well under ₹1.
            </p>
            <input className="input" placeholder="sk-ant-…" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <button
              className="primary-btn"
              onClick={async () => {
                if (!keyDraft.trim()) return
                await setSetting('anthropicKey', keyDraft.trim())
                setApiKey(keyDraft.trim())
              }}
            >
              Save key
            </button>
            <button className="ghost-btn wide" onClick={() => setStep({ s: 'confirm' })}>
              Type the label values instead
            </button>
          </div>
        )}

        {step.s === 'start' && apiKey && (
          <div className="scan-start">
            <div className="scan-frame">
              <Icon name="camera" size={40} />
              <p>Fill the frame with the nutrition table and keep it sharp.</p>
            </div>
            <button className="primary-btn" onClick={() => fileRef.current?.click()}>
              Take photo
            </button>
            <button className="ghost-btn wide" onClick={() => setStep({ s: 'confirm' })}>
              Type the values instead
            </button>
          </div>
        )}

        {step.s === 'reading' && (
          <div className="scan-reading">
            <div className="scanning">
              <img src={step.preview} alt="Label photo" />
            </div>
            <div className="pulse">Reading the label</div>
          </div>
        )}

        {step.s === 'error' && (
          <div className="scan-reading">
            {step.preview && <img src={step.preview} alt="Label photo" />}
            <p className="error">{step.message}</p>
            <button className="primary-btn" onClick={() => fileRef.current?.click()}>
              Try another photo
            </button>
            <button className="ghost-btn wide" onClick={() => setStep({ s: 'confirm' })}>
              Type the values instead
            </button>
          </div>
        )}

        {step.s === 'confirm' && (
          <>
            {step.reading && (
              <div className="confirm-banner">
                {step.preview && <img src={step.preview} alt="" />}
                <div>
                  <b>Check these numbers against the label</b>
                  <p>{step.reading.notes || `Read ${step.reading.basis === 'per_serving' ? 'per serving' : 'per 100 g'}. Fix anything that looks off.`}</p>
                </div>
              </div>
            )}
            <label className="field">
              <span>Product</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Protein bar" />
            </label>
            <label className="field">
              <span>Brand (optional)</span>
              <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />
            </label>
            {needsServing ? (
              <>
                <label className="field">
                  <span>Serving size on the label</span>
                  <div className="nfield-input">
                    <NumberInput value={servingG} onChange={setServingG} placeholder="grams" />
                    <em>g</em>
                  </div>
                </label>
                <p className="muted small">Values per serving</p>
                <NutrientForm value={servingVals} onChange={setServingVals} openMore={Object.keys(servingVals).length > 4} />
              </>
            ) : (
              <>
                <p className="muted small">Values per 100 g</p>
                <NutrientForm value={per100} onChange={setPer100} openMore={Object.keys(per100).some((k) => !['kcal', 'protein', 'carbs', 'fat'].includes(k))} />
              </>
            )}
            <label className="field big">
              <span>How much did you eat?</span>
              <div className="nfield-input">
                <NumberInput value={grams} onChange={setGrams} placeholder="grams" />
                <em>g</em>
              </div>
              {servingG ? (
                <div className="quick-amounts">
                  {[0.5, 1, 2].map((m) => (
                    <button key={m} className="ghost-btn" onClick={() => setGrams(Math.round(servingG * m * 10) / 10)}>
                      {m} serving{m === 1 ? '' : 's'}
                    </button>
                  ))}
                </div>
              ) : null}
            </label>
            {grams ? <MacroPreview n={eaten} /> : null}
            <div className="field">
              <span>Meal</span>
              <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
            </div>
            <label className="check">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Save to your foods for next time
            </label>
            <button className="primary-btn" onClick={confirm}>
              {grams ? `Log ${grams} g` : 'Log it'}
            </button>
            {step.reading && (
              <details className="raw">
                <summary>What the AI read</summary>
                <ul>
                  {NUTRIENTS.filter((d) => effective100[d.key] != null).map((d) => (
                    <li key={d.key}>
                      {d.label}: {Math.round(effective100[d.key]! * 100) / 100} {d.unit} per 100 g
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </>
  )
}
