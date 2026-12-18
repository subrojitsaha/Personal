import { db, getSetting, MEAL_SLOTS, recipeGrams, recipeTotal, save, setSetting, type Entry, type Food, type MealSlot, type Recipe, type RecipeItem, type Serving } from './db'
import { scale } from './nutrients'
import type { NutrientKey, Nutrients } from './nutrients'
import { withKcal } from './nutrients'

/**
 * Free food import: a Google Sheet with one food per row, values per 100 g.
 * Claude (in the project chat) or you add rows; the app pulls the sheet as CSV and upserts them.
 */

const COLUMNS: Record<string, NutrientKey> = {
  calorieskcal: 'kcal',
  kcal: 'kcal',
  proteing: 'protein',
  carbsg: 'carbs',
  fatg: 'fat',
  fibreg: 'fiber',
  fiberg: 'fiber',
  sugarg: 'sugar',
  saturatedfatg: 'satFat',
  transfatg: 'transFat',
  cholesterolmg: 'cholesterol',
  sodiummg: 'sodium',
  potassiummg: 'potassium',
  calciummg: 'calcium',
  ironmg: 'iron',
  magnesiummg: 'magnesium',
  zincmg: 'zinc',
  phosphorusmg: 'phosphorus',
  vitaminaug: 'vitA',
  vitamincmg: 'vitC',
  vitamindug: 'vitD',
  vitaminemg: 'vitE',
  vitaminb6mg: 'vitB6',
  vitaminb12ug: 'vitB12',
  folateug: 'folate',
}

const key = (h: string) => h.toLowerCase().replace(/µ/g, 'u').replace(/[^a-z0-9]/g, '')

export function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

/** Accept a normal sheet link, a published CSV link, or a gviz link. */
export function csvUrl(input: string, tab = 'Foods'): string {
  const url = input.trim()
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)
  if (m && m[1] !== 'e') return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`
  if (tab !== 'Foods') return ''
  return url
}

function slug(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function rowsToFoods(rows: string[][]): Food[] {
  if (rows.length < 2) return []
  const head = rows[0].map(key)
  const col = (k: string) => head.indexOf(k)
  const iName = col('name')
  if (iName < 0) throw new Error('The sheet needs a Name column in row 1.')
  const iBrand = col('brand')
  const iCat = col('category')
  const iMine = col('myfoods')
  const iLabel = col('servinglabel')
  const iServ = col('servingg')
  const foods: Food[] = []
  for (const r of rows.slice(1)) {
    const name = (r[iName] ?? '').trim()
    if (!name) continue
    const n: Nutrients = {}
    head.forEach((h, i) => {
      const k = COLUMNS[h]
      if (!k) return
      const v = Number(String(r[i] ?? '').replace(/,/g, '').trim())
      if (String(r[i] ?? '').trim() !== '' && Number.isFinite(v)) n[k] = v
    })
    const per = withKcal(n)
    if (per.kcal == null) continue
    const brand = iBrand >= 0 ? (r[iBrand] ?? '').trim() : ''
    const category = iCat >= 0 ? (r[iCat] ?? '').trim() : ''
    // "My foods" column: Yes keeps it in your food list; anything else makes it a one-off. No column at all keeps everything.
    const hidden = iMine >= 0 && !/^(y|yes|true|1)$/i.test((r[iMine] ?? '').trim())
    const g = iServ >= 0 ? Number(r[iServ]) : NaN
    const servings: Serving[] = Number.isFinite(g) && g > 0 ? [{ label: (iLabel >= 0 && r[iLabel]?.trim()) || '1 serving', grams: g }] : []
    foods.push({
      id: `sheet:${slug(name + (brand ? '-' + brand : ''))}`,
      name,
      brand: brand || undefined,
      category: category || undefined,
      hidden: hidden || undefined,
      source: 'custom',
      n: per,
      servings,
      mine: true,
      updatedAt: 0,
    })
  }
  return foods
}

export interface SheetResult {
  added: number
  updated: number
  removed: number
  /** Diary entries created or changed from the Log tab. */
  logged: number
}

export interface LogRow {
  id: string
  date: string
  meal: MealSlot
  food: string
  brand: string
  amount: number
  unit: string
  hash: string
}

function mealOf(s: string): MealSlot | null {
  const k = s.trim().toLowerCase()
  if (k.startsWith('snack')) return 'snacks'
  return MEAL_SLOTS.find((m) => m.key === k)?.key ?? null
}

/** Log tab: ID, Date (YYYY-MM-DD), Meal, Food, Brand, Amount, Unit. Returns null when the tab isn't a log. */
export function rowsToLog(rows: string[][]): LogRow[] | null {
  if (!rows.length) return null
  const head = rows[0].map(key)
  const col = (k: string) => head.indexOf(k)
  const [iId, iDate, iMeal, iFood, iBrand, iAmt, iUnit] = ['id', 'date', 'meal', 'food', 'brand', 'amount', 'unit'].map(col)
  // gviz falls back to the first tab when "Log" doesn't exist, so insist on the log's own columns.
  if (iDate < 0 || iMeal < 0 || iFood < 0) return null
  const out: LogRow[] = []
  const seen = new Map<string, number>()
  for (const r of rows.slice(1)) {
    const cell = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    let date = cell(iDate)
    const dmy = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (dmy) date = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
    const meal = mealOf(cell(iMeal))
    const food = cell(iFood)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !meal || !food) continue
    const amount = Number(cell(iAmt).replace(/,/g, '')) || 1
    const unit = cell(iUnit)
    const hash = [date, meal, food, cell(iBrand), amount, unit].join('|')
    let id = cell(iId)
    if (!id) {
      const n = (seen.get(hash) ?? 0) + 1
      seen.set(hash, n)
      id = `${hash}|${n}`
    }
    out.push({ id: slug(id), date, meal, food, brand: cell(iBrand), amount, unit, hash })
  }
  return out
}

function findFood(foods: Food[], name: string, brand: string): Food | undefined {
  const n = name.toLowerCase()
  const b = brand.toLowerCase()
  return (
    foods.find((f) => f.name.toLowerCase() === n && (f.brand ?? '').toLowerCase() === b) ??
    foods.find((f) => f.name.toLowerCase() === n && f.id.startsWith('sheet:')) ??
    foods.find((f) => f.name.toLowerCase() === n)
  )
}

/** Unit on a sheet row ("g", a serving label, or blank) to grams per unit for that food. */
function unitFor(food: Food, raw: string): { label: string; grams: number } {
  const want = raw.trim().toLowerCase()
  if (want === 'g' || want === 'gram' || want === 'grams') return { label: 'g', grams: 1 }
  if (want === 'ml') return food.servings.find((x) => x.label.toLowerCase() === 'ml') ?? { label: 'g', grams: 1 }
  return food.servings.find((x) => x.label.toLowerCase() === want) ?? food.servings[0] ?? { label: 'g', grams: 1 }
}

/** Meals tab: Meal, Food, Brand, Amount, Unit, Servings. One row per ingredient; rows sharing a Meal name make one My meal. */
async function syncMeals(url: string): Promise<number> {
  const u = csvUrl(url, 'Meals')
  if (!u) return 0
  let rows: string[][]
  try {
    const res = await fresh(u)
    if (!res.ok) return 0
    const text = await res.text()
    if (text.trimStart().startsWith('<')) return 0
    rows = parseCSV(text)
  } catch {
    return 0
  }
  const head = (rows[0] ?? []).map(key)
  const col = (k: string) => head.indexOf(k)
  const [iMeal, iFood, iBrand, iAmt, iUnit, iServ] = ['meal', 'food', 'brand', 'amount', 'unit', 'servings'].map(col)
  // gviz returns the first tab when "Meals" is missing; only the Meals header counts.
  if (iMeal < 0 || iFood < 0 || head.includes('date') || head.includes('name')) return 0
  const foods = await db.foods.filter((f) => !f.deleted).toArray()
  const groups = new Map<string, { name: string; items: RecipeItem[]; servings: number; sig: string[] }>()
  for (const r of rows.slice(1)) {
    const cell = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    const meal = cell(iMeal)
    const foodName = cell(iFood)
    if (!meal || !foodName) continue
    const food = findFood(foods, foodName, cell(iBrand))
    if (!food) continue
    const unit = unitFor(food, cell(iUnit))
    const amount = Number(cell(iAmt).replace(/,/g, '')) || (unit.label === 'g' ? 100 : 1)
    const id = `sheetmeal:${slug(meal.toLowerCase())}`
    const g = groups.get(id) ?? { name: meal, items: [], servings: 1, sig: [] }
    const serv = Number(cell(iServ))
    if (serv > 0) g.servings = serv
    g.items.push({ foodId: food.id, name: food.name, grams: Math.round(amount * unit.grams * 10) / 10, n: food.n })
    g.sig.push(food.id, String(amount), unit.label)
    groups.set(id, g)
  }
  let n = 0
  for (const [id, g] of groups) {
    const cur = await db.recipes.get(id)
    const src = JSON.stringify([g.name, g.servings, g.sig, g.items.map((i) => i.n)])
    if (cur && !cur.deleted && (cur as Recipe & { src?: string }).src === src) continue
    await save(db.recipes, { id, name: g.name, items: g.items, servings: g.servings, lastUsed: cur?.lastUsed ?? Date.now(), updatedAt: 0, src } as Recipe)
    n++
  }
  // A meal removed from the Meals tab disappears from My meals.
  const stale = await db.recipes.filter((r) => r.id.startsWith('sheetmeal:') && !r.deleted && !groups.has(r.id)).toArray()
  for (const r of stale) {
    await save(db.recipes, { ...r, deleted: true })
    n++
  }
  return n
}

/** Fetch without any cache in between, so a row added a moment ago shows up. */
function fresh(u: string) {
  return fetch(`${u}${u.includes('?') ? '&' : '?'}cb=${Date.now()}`, { cache: 'no-store' })
}

async function fetchLog(url: string): Promise<LogRow[] | null> {
  const u = csvUrl(url, 'Log')
  if (!u) return null
  try {
    const res = await fresh(u)
    if (!res.ok) return null
    const text = await res.text()
    if (text.trimStart().startsWith('<')) return null
    return rowsToLog(parseCSV(text))
  } catch {
    return null
  }
}

async function syncLog(rows: LogRow[] | null): Promise<number> {
  if (!rows) return 0
  const foods = await db.foods.filter((f) => !f.deleted).toArray()
  const recipes = await db.recipes.filter((r) => !r.deleted).toArray()
  let n = 0
  const seen = new Set<string>()
  for (const row of rows) {
    const id = `sheetlog:${row.id}`
    seen.add(id)
    const cur = await db.entries.get(id)
    // Removed in the app: leave it removed. Unchanged row: leave any edits made in the app.
    if (cur && (cur.deleted || cur.src === row.hash)) continue
    const food = findFood(foods, row.food, row.brand)
    if (!food) {
      // The row can name a My meal instead of a food; amount is servings.
      const r = recipes.find((x) => x.name.toLowerCase() === row.food.toLowerCase())
      if (!r) continue
      const total = recipeTotal(r)
      const weight = r.cookedGrams || recipeGrams(r)
      const perServing = scale(total, 1 / (r.servings || 1))
      await save(db.entries, {
        id,
        date: row.date,
        meal: row.meal,
        name: r.name,
        sub: 'My meal',
        source: 'recipe',
        refId: r.id,
        amount: row.amount,
        unit: 'serving',
        gramsPerUnit: weight / (r.servings || 1),
        per: perServing,
        per100: scale(total, 100 / (weight || 1)),
        servings: [{ label: 'serving', grams: weight / (r.servings || 1) }],
        createdAt: cur?.createdAt ?? Date.now(),
        updatedAt: 0,
        src: row.hash,
      })
      n++
      continue
    }
    const units = [...food.servings, { label: 'g', grams: 1 }]
    const want = row.unit.toLowerCase()
    const unit =
      want === 'g' || want === 'gram' || want === 'grams'
        ? units[units.length - 1]
        : (units.find((x) => x.label.toLowerCase() === want) ?? (food.servings[0] ? food.servings[0] : { label: 'g', grams: 1 }))
    const amount = !want && !food.servings[0] ? 100 : row.amount
    const entry: Entry = {
      id,
      date: row.date,
      meal: row.meal,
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
      createdAt: cur?.createdAt ?? Date.now(),
      updatedAt: 0,
      src: row.hash,
    }
    await save(db.entries, entry)
    if (!food.lastUsed && !food.hidden) await save(db.foods, { ...food, lastUsed: Date.now(), lastAmount: amount, lastUnit: unit.label })
    n++
  }
  // A row deleted from the Log tab removes its diary entry.
  const stale = await db.entries.filter((e) => e.id.startsWith('sheetlog:') && !e.deleted && !seen.has(e.id)).toArray()
  for (const e of stale) {
    await save(db.entries, { ...e, deleted: true })
    n++
  }
  return n
}

/** Steps tab: Date, Steps. Filled by the Apple Health Shortcut through the sheet's Apps Script. */
async function syncSteps(url: string): Promise<number> {
  const u = csvUrl(url, 'Steps')
  if (!u) return 0
  let rows: string[][]
  try {
    const res = await fresh(u)
    if (!res.ok) return 0
    const text = await res.text()
    if (text.trimStart().startsWith('<')) return 0
    rows = parseCSV(text)
  } catch {
    return 0
  }
  const head = (rows[0] ?? []).map(key)
  const iDate = head.indexOf('date')
  const iSteps = head.indexOf('steps')
  const iActive = head.findIndex((h) => h.startsWith('active'))
  // gviz returns the first tab when "Steps" is missing; only a Date + Steps header counts.
  if (iDate < 0 || iSteps < 0 || head.includes('meal') || head.includes('name')) return 0
  let n = 0
  for (const r of rows.slice(1)) {
    let date = (r[iDate] ?? '').trim()
    const dmy = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (dmy) date = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
    const steps = Math.round(Number((r[iSteps] ?? '').replace(/,/g, '')))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(steps) || steps < 0) continue
    const a = iActive >= 0 ? Math.round(Number((r[iActive] ?? '').replace(/,/g, ''))) : NaN
    const active = Number.isFinite(a) && a >= 0 && (r[iActive] ?? '').trim() !== '' ? a : undefined
    const cur = await db.steps.get(date)
    // A number you typed in yourself wins unless Health reports more.
    if (cur && cur.active === active && (cur.steps === steps || (cur.source === 'manual' && cur.steps > steps))) continue
    await save(db.steps, { id: date, date, steps: cur?.source === 'manual' && cur.steps > steps ? cur.steps : steps, active, source: 'health', updatedAt: 0 })
    n++
  }
  return n
}

export async function syncSheet(): Promise<SheetResult | null> {
  const url = await getSetting<string>('sheetUrl', '')
  if (!url) return null
  // Both tabs download at once.
  const logRows = fetchLog(url)
  const steps = syncSteps(url)
  let res: Response
  try {
    res = await fresh(csvUrl(url))
  } catch {
    throw new Error('Could not reach Google Sheets. Check the sheet is shared as "Anyone with the link".')
  }
  if (!res.ok) throw new Error(`Google Sheets said ${res.status}. Check the sheet is shared as "Anyone with the link".`)
  const text = await res.text()
  if (text.trimStart().startsWith('<')) throw new Error('Got a sign-in page instead of data. Share the sheet as "Anyone with the link can view".')
  const foods = rowsToFoods(parseCSV(text))
  const out: SheetResult = { added: 0, updated: 0, removed: 0, logged: 0 }
  const seen = new Set<string>()
  for (const f of foods) {
    seen.add(f.id)
    const cur = await db.foods.get(f.id)
    const same = cur && !cur.deleted && JSON.stringify([cur.name, cur.brand, cur.category, !!cur.hidden, cur.n, cur.servings]) === JSON.stringify([f.name, f.brand, f.category, !!f.hidden, f.n, f.servings])
    if (same) continue
    await save(db.foods, { ...f, lastUsed: cur?.lastUsed, lastAmount: cur?.lastAmount, lastUnit: cur?.lastUnit })
    if (cur && !cur.deleted) out.updated++
    else out.added++
  }
  // Rows deleted from the sheet disappear from the app too.
  const stale = await db.foods.filter((f) => f.id.startsWith('sheet:') && !f.deleted && !seen.has(f.id)).toArray()
  for (const f of stale) {
    await save(db.foods, { ...f, deleted: true })
    out.removed++
  }
  await syncMeals(url)
  out.logged = await syncLog(await logRows)
  await steps
  await setSetting('sheetLastSync', Date.now())
  return out
}

let inFlight: Promise<unknown> | null = null

/** Pull the sheet in the background. Skips if a pull is running or ran within minGapMs. */
export async function maybeSyncSheet(minGapMs = 10 * 1000) {
  if (inFlight) return
  const last = await getSetting<number>('sheetLastSync', 0)
  if (Date.now() - last < minGapMs) return
  try {
    inFlight = syncSheet()
    await inFlight
  } catch {
    /* shown when the user syncs by hand */
  } finally {
    inFlight = null
  }
}
