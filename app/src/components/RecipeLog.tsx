import { useState } from 'react'
import { db, MEAL_SLOTS, recipeGrams, recipeTotal, save, uid, type MealSlot, type Recipe } from '../lib/db'
import { scale } from '../lib/nutrients'
import { MacroPreview, NutrientTable } from './FoodDetail'
import { RecipeEditor } from './RecipeEditor'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export function RecipeLog({ recipe, date, meal: initial }: { recipe: Recipe; date: string; meal: MealSlot }) {
  const nav = useNav()
  const total = recipeTotal(recipe)
  const weight = recipe.cookedGrams || recipeGrams(recipe)
  const [mode, setMode] = useState<'serving' | 'g'>('serving')
  const [amount, setAmount] = useState<number | undefined>(1)
  const [meal, setMeal] = useState<MealSlot>(initial)
  const perServing = scale(total, 1 / (recipe.servings || 1))
  const per100 = scale(total, 100 / weight)
  const shown = mode === 'serving' ? scale(perServing, amount ?? 0) : scale(per100, (amount ?? 0) / 100)

  async function add() {
    if (!amount || amount <= 0) return
    await save(db.entries, {
      id: uid(),
      date,
      meal,
      name: recipe.name,
      sub: 'My meal',
      source: 'recipe',
      refId: recipe.id,
      amount,
      unit: mode === 'serving' ? 'serving' : 'g',
      gramsPerUnit: mode === 'serving' ? weight / (recipe.servings || 1) : 1,
      per: mode === 'serving' ? perServing : scale(per100, 0.01),
      per100,
      servings: [{ label: 'serving', grams: weight / (recipe.servings || 1) }],
      createdAt: Date.now(),
      updatedAt: 0,
    })
    await save(db.recipes, { ...recipe, lastUsed: Date.now() })
    toast(`Added to ${MEAL_SLOTS.find((m) => m.key === meal)!.label}`)
    nav.popAll()
  }

  return (
    <>
      <PanelHeader title="Add meal" right={<button className="link-btn" onClick={() => nav.push(<RecipeEditor recipe={recipe} />)}><Icon name="edit" size={18} /></button>} />
      <div className="panel-body">
        <h2 className="detail-title">{recipe.name}</h2>
        <p className="muted">
          {recipe.items.map((i) => i.name).join(', ')}
        </p>
        <MacroPreview n={shown} />
        <div className="field">
          <span>Log by</span>
          <Segmented
            options={[
              { key: 'serving', label: `Servings (of ${recipe.servings})` },
              { key: 'g', label: 'Grams' },
            ]}
            value={mode}
            onChange={(m) => {
              setMode(m)
              setAmount(m === 'serving' ? 1 : Math.round(weight / (recipe.servings || 1)))
            }}
          />
        </div>
        <label className="field">
          <span>{mode === 'serving' ? 'Servings' : 'Grams eaten'}</span>
          <NumberInput value={amount} onChange={setAmount} />
          {mode === 'g' && !recipe.cookedGrams && <small className="muted">Tip: add the cooked weight to this meal for accurate grams.</small>}
        </label>
        <div className="field">
          <span>Meal</span>
          <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
        </div>
        <button className="primary-btn" onClick={add}>
          Add to diary
        </button>
        <NutrientTable n={shown} />
      </div>
    </>
  )
}
