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
  const foods = useLiveQuery(() => db.foods.filter((f) => f.mine && !f.deleted && !f.hidden).sortBy('name'), []) ?? []
  const recipes = useLiveQuery(() => db.recipes.filter((r) => !r.deleted).sortBy('name'), []) ?? []

  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Saved</h1>
        <button
          className="pill-btn"
          onClick={() => nav.push(tab === 'foods' ? <FoodEditor /> : <RecipeEditor recipe={{ id: uid(), name: '', items: [], servings: 1, updatedAt: 0 }} isNew />)}
        >
          <Icon name="plus" size={16} /> New {tab === 'foods' ? 'food' : 'meal'}
        </button>
      </div>
      <Segmented
        options={[
          { key: 'foods', label: `My foods (${foods.length})` },
          { key: 'meals', label: `My meals (${recipes.length})` },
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
                    {fmt(f.n.protein)} g protein per 100 g{f.source === 'label' ? ', scanned' : ''}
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
          <Empty icon="leaf" title="Nothing saved yet" body="Create a food by hand, or scan a label while logging. It lands here for next time." />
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
                      {r.items.length} ingredients, makes {r.servings}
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
          <Empty icon="bowl" title="No meals yet" body="Build your usual poha or dal-chawal from ingredients once, then log it in one tap." />
        ))}
    </div>
  )
}
