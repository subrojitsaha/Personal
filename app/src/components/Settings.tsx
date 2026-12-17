import { useEffect, useState } from 'react'
import { db, DEFAULT_GOALS, getSetting, save, setSetting, SYNCED_TABLES, type Goals } from '../lib/db'
import { getSyncConfig, onSyncStatus, getSyncStatus, setupSQL, syncNow, testSync, type SyncConfig, type SyncStatus } from '../lib/sync'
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
      <KeysCard />
      <SyncCard />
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

function GoalsCard() {
  const goals = useGoals()
  const [g, setG] = useState<Goals>(goals)
  useEffect(() => setG(goals), [goals])
  const fromMacros = g.protein * 4 + g.carbs * 4 + g.fat * 9
  const field = (k: keyof Omit<Goals, 'id' | 'updatedAt' | 'deleted' | 'dirty'>, label: string, unit: string) => (
    <label className="nline">
      <span>{label}</span>
      <NumberInput value={g[k]} onChange={(v) => setG({ ...g, [k]: v ?? 0 })} />
      <em>{unit}</em>
    </label>
  )
  return (
    <section className="card">
      <h2 className="card-title">Daily goals</h2>
      {field('kcal', 'Calories', 'kcal')}
      {field('protein', 'Protein', 'g')}
      {field('carbs', 'Carbs', 'g')}
      {field('fat', 'Fat', 'g')}
      {field('steps', 'Steps', 'steps')}
      {Math.abs(fromMacros - g.kcal) > 50 && (
        <p className="hint">
          Your macros add up to {Math.round(fromMacros)} kcal.{' '}
          <button className="link-btn small" onClick={() => setG({ ...g, kcal: Math.round(fromMacros) })}>
            Use that
          </button>
        </p>
      )}
      <button
        className="primary-btn"
        onClick={async () => {
          await save(db.prefs, { ...DEFAULT_GOALS, ...g, id: 'goals' })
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
        Foods in your MyPal Foods Google Sheet show up in Your foods. The app checks the sheet each time you open it. Send a label photo to Claude and it adds the row for you.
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

function KeysCard() {
  const [ak, setAk] = useState('')
  const [uk, setUk] = useState('')
  useEffect(() => {
    void getSetting('anthropicKey', '').then(setAk)
    void getSetting('usdaKey', '').then(setUk)
  }, [])
  return (
    <section className="card">
      <h2 className="card-title">Keys (optional)</h2>
      <p className="muted small">Only needed for scanning labels inside the app, which costs a little per scan. Without a key, send label photos to Claude and use the food sheet instead. Keys stay on this phone.</p>
      <label className="field">
        <span>Anthropic API key (label scanning)</span>
        <input className="input" type="password" value={ak} onChange={(e) => setAk(e.target.value)} placeholder="sk-ant-…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </label>
      <label className="field">
        <span>USDA API key (optional, removes the hourly limit)</span>
        <input className="input" value={uk} onChange={(e) => setUk(e.target.value)} placeholder="DEMO_KEY" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </label>
      <button
        className="primary-btn"
        onClick={async () => {
          await setSetting('anthropicKey', ak.trim())
          await setSetting('usdaKey', uk.trim())
          toast('Keys saved')
        }}
      >
        Save keys
      </button>
    </section>
  )
}

function randomSecret() {
  const b = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, '').slice(0, 24)
}

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast(`${what} copied`),
    () => toast('Copy failed'),
  )
}

function SyncCard() {
  const [c, setC] = useState<SyncConfig>({ url: '', key: '', secret: '' })
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus())
  const [msg, setMsg] = useState('')
  useEffect(() => {
    void getSyncConfig().then((x) => setC(x ?? { url: '', key: '', secret: randomSecret() }))
    return onSyncStatus(setStatus)
  }, [])
  const base = c.url.replace(/\/+$/, '')

  async function connect() {
    setMsg('Testing…')
    const err = await testSync(c)
    if (err) return setMsg(err)
    await setSetting('sync', c)
    setMsg('Connected. Syncing now.')
    await syncNow()
  }

  return (
    <section className="card">
      <h2 className="card-title">
        Sync and steps <SyncBadge s={status} />
      </h2>
      <p className="muted small">
        Connect a free Supabase project to back up your diary, sync across devices, and receive steps from an iPhone Shortcut. Without it, everything stays on this phone and you enter steps by hand.
      </p>
      <label className="field">
        <span>Project URL</span>
        <input className="input" value={c.url} onChange={(e) => setC({ ...c, url: e.target.value.trim() })} placeholder="https://abcd.supabase.co" autoCapitalize="off" autoCorrect="off" />
      </label>
      <label className="field">
        <span>Publishable (anon) key</span>
        <input className="input" value={c.key} onChange={(e) => setC({ ...c, key: e.target.value.trim() })} placeholder="sb_publishable_… or eyJ…" autoCapitalize="off" autoCorrect="off" />
      </label>
      <label className="field">
        <span>Private sync key (generated, keep it secret)</span>
        <div className="amount-row">
          <input className="input mono" value={c.secret} onChange={(e) => setC({ ...c, secret: e.target.value.trim() })} autoCapitalize="off" autoCorrect="off" />
          <button className="ghost-btn" onClick={() => copy(c.secret, 'Sync key')}>
            <Icon name="copy" size={16} />
          </button>
        </div>
      </label>
      <button className="ghost-btn wide" onClick={() => copy(setupSQL(c.secret), 'Setup SQL')}>
        <Icon name="copy" size={16} /> Copy setup SQL for Supabase
      </button>
      <button className="primary-btn" disabled={!c.url || !c.key || !c.secret} onClick={connect}>
        Connect and sync
      </button>
      {msg && <p className="hint">{msg}</p>}
      {status.state === 'error' && <p className="error">{status.message}</p>}
      {base && c.key && (
        <details className="raw">
          <summary>Values for the steps Shortcut</summary>
          <p className="muted small">URL</p>
          <button className="code" onClick={() => copy(`${base}/rest/v1/rpc/mypal_log_steps`, 'URL')}>{base}/rest/v1/rpc/mypal_log_steps</button>
          <p className="muted small">Headers: apikey, Authorization (Bearer + key), x-mypal-key</p>
          <button className="code" onClick={() => copy(c.key, 'Key')}>apikey = {c.key.slice(0, 18)}…</button>
          <button className="code" onClick={() => copy(`Bearer ${c.key}`, 'Authorization')}>Authorization = Bearer {c.key.slice(0, 12)}…</button>
          <button className="code" onClick={() => copy(c.secret, 'Sync key')}>x-mypal-key = {c.secret}</button>
          <p className="muted small">JSON body: day (text, yyyy-MM-dd) and steps (number)</p>
        </details>
      )}
    </section>
  )
}

function SyncBadge({ s }: { s: SyncStatus }) {
  const text = s.state === 'off' ? 'Off' : s.state === 'syncing' ? 'Syncing' : s.state === 'error' ? 'Error' : 'On'
  return <span className={`badge ${s.state}`}>{text}</span>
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
