import { useEffect, useState } from 'react'
import { db, DEFAULT_GOALS, getSetting, save, setSetting, SYNCED_TABLES, type Goals } from '../lib/db'
import { syncNow } from '../lib/sync'
import { useGoals } from '../lib/stats'
import { syncSheet } from '../lib/sheet'
import { Icon, NumberInput, toast } from './ui'

export function Settings() {
  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Settings</h1>
      </div>
      <GoalsCard />
      <SheetCard />
      <StepsCard />
      <BackupCard />
      <section className="card about">
        <h2 className="card-title">Food data</h2>
        <p className="muted small">
          Your own foods come first. Indian ingredients come from IFCT 2017 (National Institute of Nutrition), bundled in the app and available offline. Packaged products come from Open Food Facts and generic foods from USDA FoodData Central, both searched online.
        </p>
      </section>
    </div>
  )
}

type Split = { protein: number; carbs: number; fat: number }

function splitOf(g: Goals): Split {
  if (g.pct) return g.pct
  const k = g.kcal || 2000
  const protein = Math.round(((g.protein * 4) / k) * 100)
  const fat = Math.round(((g.fat * 9) / k) * 100)
  return { protein, fat, carbs: Math.max(0, 100 - protein - fat) }
}

/** Grams from calories and % split: protein and carbs 4 kcal/g, fat 9 kcal/g. */
function gramsOf(kcal: number, s: Split) {
  return {
    protein: Math.round((kcal * s.protein) / 100 / 4),
    carbs: Math.round((kcal * s.carbs) / 100 / 4),
    fat: Math.round((kcal * s.fat) / 100 / 9),
  }
}

function GoalsCard() {
  const goals = useGoals()
  const [kcal, setKcal] = useState(goals.kcal)
  const [split, setSplit] = useState<Split>(splitOf(goals))
  const [steps, setSteps] = useState(goals.steps)
  const [activePct, setActivePct] = useState(goals.activePct ?? 100)
  useEffect(() => {
    setKcal(goals.kcal)
    setSplit(splitOf(goals))
    setSteps(goals.steps)
    setActivePct(goals.activePct ?? 100)
  }, [goals])
  const grams = gramsOf(kcal, split)
  const total = split.protein + split.carbs + split.fat
  const row = (k: keyof Split, label: string) => (
    <label className="nline">
      <span>{label}</span>
      <NumberInput value={split[k]} onChange={(v) => setSplit({ ...split, [k]: v ?? 0 })} />
      <em>%</em>
      <strong className="grams">{grams[k]}g</strong>
    </label>
  )
  return (
    <section className="card">
      <h2 className="card-title">Daily goals</h2>
      <label className="nline">
        <span>Calories</span>
        <NumberInput value={kcal} onChange={(v) => setKcal(v ?? 0)} />
        <em>cal</em>
      </label>
      <p className="muted small">Split your calories between macros. Grams are worked out for you.</p>
      {row('protein', 'Protein')}
      {row('carbs', 'Carbs')}
      {row('fat', 'Fat')}
      <p className={`split-total${total === 100 ? '' : ' bad'}`}>
        {total === 100 ? 'Adds up to 100%' : `Adds up to ${total}%. Make it 100% to save.`}
      </p>
      <label className="nline">
        <span>Steps</span>
        <NumberInput value={steps} onChange={(v) => setSteps(v ?? 0)} />
        <em>steps</em>
      </label>
      <label className="nline">
        <span>Active calories added</span>
        <NumberInput value={activePct} onChange={(v) => setActivePct(Math.max(0, Math.min(100, v ?? 0)))} />
        <em>%</em>
      </label>
      <p className="muted small">Share of the active calories you burn (from Apple Health) added to that day's calorie target. 100% adds all of it, 0% keeps the target fixed.</p>
      <button
        className="primary-btn"
        disabled={total !== 100 || !kcal}
        onClick={async () => {
          await save(db.prefs, { ...DEFAULT_GOALS, ...goals, id: 'goals', kcal, steps, activePct, pct: split, ...grams })
          toast('Goals saved')
        }}
      >
        Save goals
      </button>
    </section>
  )
}

function SheetCard() {
  const [url, setUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(0)
  useEffect(() => {
    void getSetting('sheetUrl', '').then(setUrl)
    void getSetting('sheetLastSync', 0).then(setLast)
  }, [])
  async function pull() {
    setBusy(true)
    setMsg('')
    await setSetting('sheetUrl', url.trim())
    try {
      const r = await syncSheet()
      if (r) {
        const parts = [r.added && `${r.added} new`, r.updated && `${r.updated} updated`, r.removed && `${r.removed} removed`, r.logged && `${r.logged} diary entr${r.logged === 1 ? 'y' : 'ies'} from Log`].filter(Boolean)
        setMsg(parts.length ? `Done: ${parts.join(', ')}.` : 'Already up to date.')
        setLast(Date.now())
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <section className="card">
      <h2 className="card-title">Food sheet</h2>
      <p className="muted small">
        Foods in your MyPal Foods Google Sheet show up in My foods, and the Log tab fills your diary. The app checks the sheet every 15 seconds while it's open.
      </p>
      <label className="field">
        <span>Sheet link</span>
        <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </label>
      <button className="primary-btn" disabled={!url.trim() || busy} onClick={pull}>
        {busy ? 'Pulling foods' : 'Pull foods now'}
      </button>
      {msg && <p className="hint">{msg}</p>}
      {last > 0 && !msg && <p className="hint">Last pulled {new Date(last).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>}
    </section>
  )
}

const STEPS_SCRIPT = `// MyPal: receives today's steps and active calories from the Apple Health Shortcut.
function num(v) {
  var n = Math.round(parseFloat(String(v || '').replace(/[^0-9.]/g, '')));
  return isFinite(n) ? n : null;
}
function doGet(e) {
  var p = e.parameter;
  var steps = num(p.steps);
  var active = num(p.active);
  if (steps === null) return ContentService.createTextOutput('No steps');
  var day = p.date || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var sh = SpreadsheetApp.getActive().getSheetByName('Steps');
  if (sh.getRange(1, 3).getValue() === '') sh.getRange(1, 3).setValue('Active');
  var rows = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getDisplayValues();
  var msg = day + ': ' + steps + ' steps' + (active === null ? '' : ', ' + active + ' active cal');
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === day) {
      sh.getRange(i + 1, 2).setValue(steps);
      if (active !== null) sh.getRange(i + 1, 3).setValue(active);
      return ContentService.createTextOutput('Updated ' + msg);
    }
  }
  sh.appendRow(active === null ? [day, steps] : [day, steps, active]);
  return ContentService.createTextOutput('Added ' + msg);
}`

function StepsCard() {
  return (
    <section className="card">
      <h2 className="card-title">Steps from Apple Health</h2>
      <p className="muted small">
        A web app can't read Apple Health directly, so an iPhone Shortcut reads today's steps and puts them in your food sheet's Steps tab. The app picks them up from there. One-time setup, about 10 minutes; full steps are in the setup guide.
      </p>
      <details className="raw">
        <summary>1. Add the script to your sheet</summary>
        <p className="muted small">In the sheet on a computer: Extensions, Apps Script. Replace everything with this, save, then Deploy, New deployment, type Web app, Execute as Me, Who has access Anyone. Copy the Web app URL.</p>
        <button className="ghost-btn wide" onClick={() => copy(STEPS_SCRIPT, 'Script')}>
          <Icon name="copy" size={16} /> Copy script
        </button>
      </details>
      <details className="raw">
        <summary>2. Make the Shortcut</summary>
        <p className="muted small">
          New shortcut named MyPal steps: Find Health Samples (Type is Steps, Start Date is today), Calculate Statistics (Sum). Then Find Health Samples again (Type is Active Energy, Start Date is today), Calculate Statistics (Sum). Then URL: your Web app URL, then ?steps= and the first Sum, then &active= and the second Sum. Then Get Contents of URL. Then in Automation, add Time of Day automations (for example 1 PM, 6 PM and 10 PM) with Automation on.
        </p>
      </details>
      <ShortcutName />
    </section>
  )
}

function ShortcutName() {
  const [name, setName] = useState('')
  useEffect(() => {
    void getSetting<string>('stepsShortcut', 'MyPal steps').then(setName)
  }, [])
  return (
    <label className="field">
      <span>Shortcut name (used by the Sync button on Home)</span>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => void setSetting('stepsShortcut', name.trim() || 'MyPal steps')}
        placeholder="MyPal steps"
      />
    </label>
  )
}

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast(`${what} copied`),
    () => toast('Copy failed'),
  )
}

function BackupCard() {
  async function exportAll() {
    const out: Record<string, unknown[]> = {}
    for (const t of SYNCED_TABLES) out[t] = await db.table(t).toArray()
    const blob = new Blob([JSON.stringify({ app: 'mypal', version: 1, exportedAt: new Date().toISOString(), data: out })], { type: 'application/json' })
    const file = new File([blob], `mypal-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {})
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = file.name
      a.click()
    }
  }
  async function importFile(f: File | undefined) {
    if (!f) return
    try {
      const json = JSON.parse(await f.text())
      if (json.app !== 'mypal') throw new Error('Not a MyPal backup')
      for (const t of SYNCED_TABLES) {
        const rows = (json.data?.[t] ?? []) as { updatedAt: number }[]
        await db.table(t).bulkPut(rows.map((r) => ({ ...r, dirty: 1 })))
      }
      toast('Backup restored')
      void syncNow()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import failed')
    }
  }
  return (
    <section className="card">
      <h2 className="card-title">Backup</h2>
      <p className="muted small">Export everything as a file, for example to iCloud Drive.</p>
      <div className="two">
        <button className="ghost-btn wide" onClick={exportAll}>
          Export
        </button>
        <label className="ghost-btn wide">
          Import
          <input type="file" accept="application/json,.json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
        </label>
      </div>
    </section>
  )
}
