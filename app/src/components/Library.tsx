import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, recipeTotal, uid } from '../lib/db'
import { fmt, scale } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { RecipeEditor } from './RecipeEditor'
import { Empty, Icon, Segmented, useNav } from './ui'

export function Library() {
  const nav = useNav()
  const [tab, setTab] = useState<'foods' | 'meals'>('foods')
  const foods = useLiveQuery(() => db.foods.filter((f) => f.mine && !f.deleted).sortBy('name'), []) ?? []
  const recipes = useLiveQuery(() => db.recipes.filter((r) => !r.deleted).sortBy('name'), []) ?? []

  return (
    <div className="screen">
      <div className="screen-title">
        <h1>My library</h1>
        <button
          className="pill-btn"
          onClick={() => nav.push(tab === 'foods' ? <FoodEditor /> : <RecipeEditor recipe={{ id: uid(), name: '', items: [], servings: 1, updatedAt: 0 }} isNew />)}
        >
          <Icon name="plus" size={16} /> New {tab === 'foods' ? 'food' : 'meal'}
        </button>
      </div>
      <Segmented
        options={[
          { key: 'foods', label: `Foods (${foods.length})` },
          { key: 'meals', label: `Meals (${recipes.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'foods' &&
        (foods.length ? (
          <div className="card list">
            {foods.map((f) => (
              <button key={f.id} className="row" onClick={() => nav.push(<FoodEditor food={f} />)}>
                <div className="row-main">
                  <div className="row-title">{f.name}</div>
                  <div className="row-sub">
                    {f.source === 'label' ? 'Scanned' : f.source === 'custom' ? 'Created' : f.brand} · P {fmt(f.n.protein)} C {fmt(f.n.carbs)} F {fmt(f.n.fat)} per 100 g
                  </div>
                </div>
                <div className="row-side">
                  <div className="num">{fmt(f.n.kcal)}</div>
                  <div className="pcf">kcal</div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="leaf" title="No custom foods yet" body="Create foods by hand, or scan a label when you log. They show up here." />
        ))}
      {tab === 'meals' &&
        (recipes.length ? (
          <div className="card list">
            {recipes.map((r) => {
              const per = scale(recipeTotal(r), 1 / (r.servings || 1))
              return (
                <button key={r.id} className="row" onClick={() => nav.push(<RecipeEditor recipe={r} />)}>
                  <div className="row-main">
                    <div className="row-title">{r.name}</div>
                    <div className="row-sub">
                      {r.items.length} items · {r.servings} serving{r.servings === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="row-side">
                    <div className="num">{fmt(per.kcal)}</div>
                    <div className="pcf">kcal/serving</div>
                  </div>
                </button>
              )
            })}
          </div>
        ) : (
          <Empty icon="bowl" title="No meals yet" body="Build a meal from ingredients, like your usual poha or dal-chawal, and log it in one tap." />
        ))}
    </div>
  )
}
