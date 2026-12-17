import type { Food, Serving } from './db'
import type { NutrientKey, Nutrients } from './nutrients'
import { withKcal } from './nutrients'

interface IfctRow {
  id: string
  name: string
  group: string
  alt: string
  n: Nutrients
}

let ifctCache: IfctRow[] | null = null
async function ifct(): Promise<IfctRow[]> {
  if (!ifctCache) ifctCache = (await import('../data/ifct.json')).default as IfctRow[]
  return ifctCache
}

function norm(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ')
}

/** Score how well a name matches every word of the query. 0 = no match. */
export function matchScore(name: string, q: string): number {
  const n = norm(name)
  const words = norm(q).split(/\s+/).filter(Boolean)
  if (!words.length) return 0
  let score = 0
  for (const w of words) {
    const i = n.indexOf(w)
    if (i < 0) return 0
    score += i === 0 ? 3 : n[i - 1] === ' ' ? 2 : 1
  }
  return score - n.length / 100
}

export async function searchIfct(q: string, limit = 30): Promise<Food[]> {
  const rows = await ifct()
  return rows
    .map((r) => ({ r, s: Math.max(matchScore(r.name, q), matchScore(r.alt, q)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ r }) => ({
      id: r.id,
      name: r.name,
      brand: r.alt && !norm(r.name).includes(norm(r.alt).trim()) ? r.alt : undefined,
      source: 'ifct' as const,
      n: r.n,
      servings: [],
      mine: false,
      updatedAt: 0,
    }))
}

// ---------- Open Food Facts (packaged products) ----------

const OFF_MAP: [string, NutrientKey, number][] = [
  ['energy-kcal_100g', 'kcal', 1],
  ['proteins_100g', 'protein', 1],
  ['carbohydrates_100g', 'carbs', 1],
  ['fat_100g', 'fat', 1],
  ['fiber_100g', 'fiber', 1],
  ['sugars_100g', 'sugar', 1],
  ['saturated-fat_100g', 'satFat', 1],
  ['trans-fat_100g', 'transFat', 1],
  ['cholesterol_100g', 'cholesterol', 1000],
  ['sodium_100g', 'sodium', 1000],
  ['potassium_100g', 'potassium', 1000],
  ['calcium_100g', 'calcium', 1000],
  ['iron_100g', 'iron', 1000],
  ['magnesium_100g', 'magnesium', 1000],
  ['zinc_100g', 'zinc', 1000],
  ['vitamin-a_100g', 'vitA', 1e6],
  ['vitamin-c_100g', 'vitC', 1000],
  ['vitamin-d_100g', 'vitD', 1e6],
  ['vitamin-b12_100g', 'vitB12', 1e6],
]

interface OffProduct {
  code: string
  product_name?: string
  brands?: string
  nutriments?: Record<string, number | string>
  serving_quantity?: number | string
  serving_size?: string
}

export async function searchOFF(q: string, signal?: AbortSignal): Promise<Food[]> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,brands,nutriments,serving_quantity,serving_size`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Open Food Facts: ${res.status}`)
  const json = (await res.json()) as { products?: OffProduct[] }
  return (json.products ?? [])
    .filter((p) => p.product_name && p.nutriments)
    .map((p) => {
      const n: Nutrients = {}
      for (const [src, key, mul] of OFF_MAP) {
        const v = Number(p.nutriments![src])
        if (Number.isFinite(v) && p.nutriments![src] !== '') n[key] = v * mul
      }
      if (n.kcal == null) {
        const kj = Number(p.nutriments!['energy_100g'])
        if (Number.isFinite(kj)) n.kcal = kj / 4.184
      }
      const servings: Serving[] = []
      const sq = Number(p.serving_quantity)
      if (Number.isFinite(sq) && sq > 0) servings.push({ label: p.serving_size || `${sq} g serving`, grams: sq })
      return {
        id: `off:${p.code}`,
        name: p.product_name!.trim(),
        brand: p.brands?.split(',')[0]?.trim() || 'Open Food Facts',
        source: 'off' as const,
        n: withKcal(n),
        servings,
        mine: false,
        updatedAt: 0,
      }
    })
    .filter((f) => f.n.kcal != null)
}

// ---------- USDA FoodData Central (generic foods, rich micronutrients) ----------

const USDA_MAP: Record<string, NutrientKey> = {
  '208': 'kcal',
  '203': 'protein',
  '205': 'carbs',
  '204': 'fat',
  '291': 'fiber',
  '269': 'sugar',
  '606': 'satFat',
  '605': 'transFat',
  '601': 'cholesterol',
  '307': 'sodium',
  '306': 'potassium',
  '301': 'calcium',
  '303': 'iron',
  '304': 'magnesium',
  '309': 'zinc',
  '305': 'phosphorus',
  '320': 'vitA',
  '401': 'vitC',
  '328': 'vitD',
  '323': 'vitE',
  '415': 'vitB6',
  '418': 'vitB12',
  '435': 'folate',
}

interface UsdaFood {
  fdcId: number
  description: string
  dataType: string
  foodNutrients: { nutrientNumber?: string; value?: number; unitName?: string }[]
}

export async function searchUSDA(q: string, apiKey: string, signal?: AbortSignal): Promise<Food[]> {
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey || 'DEMO_KEY')}&query=${encodeURIComponent(q)}&pageSize=20&dataType=${encodeURIComponent('Foundation,SR Legacy')}`
  const res = await fetch(url, { signal })
  if (res.status === 429) throw new Error('USDA: hourly limit reached. Add your own free key in Settings.')
  if (!res.ok) throw new Error(`USDA: ${res.status}`)
  const json = (await res.json()) as { foods?: UsdaFood[] }
  return (json.foods ?? []).map((f) => {
    const n: Nutrients = {}
    let atwater: number | undefined
    for (const fn of f.foodNutrients) {
      if (fn.value == null || !fn.nutrientNumber) continue
      const key = USDA_MAP[fn.nutrientNumber]
      if (key === 'kcal' && fn.unitName && fn.unitName.toLowerCase() !== 'kcal') continue
      if (key) n[key] = fn.value
      if (fn.nutrientNumber === '957' || fn.nutrientNumber === '958') atwater ??= fn.value
    }
    if (n.kcal == null && atwater != null) n.kcal = atwater
    return {
      id: `usda:${f.fdcId}`,
      name: f.description.charAt(0) + f.description.slice(1).toLowerCase(),
      brand: 'USDA',
      source: 'usda' as const,
      n: withKcal(n),
      servings: [],
      mine: false,
      updatedAt: 0,
    }
  })
}
