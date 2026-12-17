// Nutrient catalogue. All food values are stored per 100 g in these units.
export type NutrientKey =
  | 'kcal' | 'protein' | 'carbs' | 'fat'
  | 'fiber' | 'sugar' | 'satFat' | 'transFat' | 'cholesterol' | 'sodium'
  | 'potassium' | 'calcium' | 'iron' | 'magnesium' | 'zinc' | 'phosphorus'
  | 'vitA' | 'vitC' | 'vitD' | 'vitE' | 'vitB6' | 'vitB12' | 'folate'

export type Nutrients = Partial<Record<NutrientKey, number>>

export interface NutrientDef {
  key: NutrientKey
  label: string
  unit: 'kcal' | 'g' | 'mg' | 'µg'
  /** Approximate adult daily value, used for % bars. Limits are marked `limit`. */
  dv?: number
  limit?: boolean
  group: 'energy' | 'macro' | 'detail' | 'mineral' | 'vitamin'
}

export const NUTRIENTS: NutrientDef[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', group: 'energy' },
  { key: 'protein', label: 'Protein', unit: 'g', group: 'macro' },
  { key: 'carbs', label: 'Carbs', unit: 'g', group: 'macro' },
  { key: 'fat', label: 'Fat', unit: 'g', group: 'macro' },
  { key: 'fiber', label: 'Fibre', unit: 'g', dv: 28, group: 'detail' },
  { key: 'sugar', label: 'Sugar', unit: 'g', dv: 50, limit: true, group: 'detail' },
  { key: 'satFat', label: 'Saturated fat', unit: 'g', dv: 20, limit: true, group: 'detail' },
  { key: 'transFat', label: 'Trans fat', unit: 'g', dv: 2, limit: true, group: 'detail' },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg', dv: 300, limit: true, group: 'detail' },
  { key: 'sodium', label: 'Sodium', unit: 'mg', dv: 2000, limit: true, group: 'mineral' },
  { key: 'potassium', label: 'Potassium', unit: 'mg', dv: 3500, group: 'mineral' },
  { key: 'calcium', label: 'Calcium', unit: 'mg', dv: 1000, group: 'mineral' },
  { key: 'iron', label: 'Iron', unit: 'mg', dv: 18, group: 'mineral' },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg', dv: 420, group: 'mineral' },
  { key: 'zinc', label: 'Zinc', unit: 'mg', dv: 11, group: 'mineral' },
  { key: 'phosphorus', label: 'Phosphorus', unit: 'mg', dv: 1000, group: 'mineral' },
  { key: 'vitA', label: 'Vitamin A', unit: 'µg', dv: 900, group: 'vitamin' },
  { key: 'vitC', label: 'Vitamin C', unit: 'mg', dv: 90, group: 'vitamin' },
  { key: 'vitD', label: 'Vitamin D', unit: 'µg', dv: 15, group: 'vitamin' },
  { key: 'vitE', label: 'Vitamin E', unit: 'mg', dv: 15, group: 'vitamin' },
  { key: 'vitB6', label: 'Vitamin B6', unit: 'mg', dv: 1.7, group: 'vitamin' },
  { key: 'vitB12', label: 'Vitamin B12', unit: 'µg', dv: 2.4, group: 'vitamin' },
  { key: 'folate', label: 'Folate', unit: 'µg', dv: 400, group: 'vitamin' },
]

export const NUTRIENT_BY_KEY = Object.fromEntries(NUTRIENTS.map((d) => [d.key, d])) as Record<NutrientKey, NutrientDef>

export function scale(n: Nutrients, factor: number): Nutrients {
  const out: Nutrients = {}
  for (const k in n) {
    const v = n[k as NutrientKey]
    if (v != null && Number.isFinite(v)) out[k as NutrientKey] = v * factor
  }
  return out
}

export function add(a: Nutrients, b: Nutrients): Nutrients {
  const out: Nutrients = { ...a }
  for (const k in b) {
    const v = b[k as NutrientKey]
    if (v != null && Number.isFinite(v)) out[k as NutrientKey] = (out[k as NutrientKey] ?? 0) + v
  }
  return out
}

export function sum(list: Nutrients[]): Nutrients {
  return list.reduce<Nutrients>((acc, n) => add(acc, n), {})
}

/** Fill calories from macros when a source omits energy. */
export function withKcal(n: Nutrients): Nutrients {
  if (n.kcal != null) return n
  if (n.protein == null && n.carbs == null && n.fat == null) return n
  return { ...n, kcal: (n.protein ?? 0) * 4 + (n.carbs ?? 0) * 4 + (n.fat ?? 0) * 9 }
}

export function fmt(v: number | undefined, unit?: string): string {
  if (v == null || !Number.isFinite(v)) return '–'
  const abs = Math.abs(v)
  const s = abs >= 100 || unit === 'kcal' ? Math.round(v).toString() : abs >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString()
  return unit ? `${s} ${unit}` : s
}
