import { db, getSetting, save, setSetting, type Food, type Serving } from './db'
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
export function csvUrl(input: string): string {
  const url = input.trim()
  if (/output=csv|tqx=out:csv/.test(url)) return url
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)
  if (m && m[1] !== 'e') return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&sheet=Foods`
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
    const g = iServ >= 0 ? Number(r[iServ]) : NaN
    const servings: Serving[] = Number.isFinite(g) && g > 0 ? [{ label: (iLabel >= 0 && r[iLabel]?.trim()) || '1 serving', grams: g }] : []
    foods.push({
      id: `sheet:${slug(name + (brand ? '-' + brand : ''))}`,
      name,
      brand: brand || undefined,
      category: category || undefined,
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
}

export async function syncSheet(): Promise<SheetResult | null> {
  const url = await getSetting<string>('sheetUrl', '')
  if (!url) return null
  let res: Response
  try {
    res = await fetch(csvUrl(url), { cache: 'no-store' })
  } catch {
    throw new Error('Could not reach Google Sheets. Check the sheet is shared as "Anyone with the link".')
  }
  if (!res.ok) throw new Error(`Google Sheets said ${res.status}. Check the sheet is shared as "Anyone with the link".`)
  const text = await res.text()
  if (text.trimStart().startsWith('<')) throw new Error('Got a sign-in page instead of data. Share the sheet as "Anyone with the link can view".')
  const foods = rowsToFoods(parseCSV(text))
  const out: SheetResult = { added: 0, updated: 0, removed: 0 }
  const seen = new Set<string>()
  for (const f of foods) {
    seen.add(f.id)
    const cur = await db.foods.get(f.id)
    const same = cur && !cur.deleted && JSON.stringify([cur.name, cur.brand, cur.category, cur.n, cur.servings]) === JSON.stringify([f.name, f.brand, f.category, f.n, f.servings])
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
  await setSetting('sheetLastSync', Date.now())
  return out
}

/** Pull the sheet when the app opens, at most every 10 minutes. */
export async function maybeSyncSheet(minGapMs = 10 * 60 * 1000) {
  const last = await getSetting<number>('sheetLastSync', 0)
  if (Date.now() - last < minGapMs) return
  try {
    await syncSheet()
  } catch {
    /* shown when the user syncs by hand */
  }
}
