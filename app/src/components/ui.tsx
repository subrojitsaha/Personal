import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

// ---------- Navigation: a stack of full-screen panels over the tabs ----------

interface NavApi {
  push: (node: ReactNode) => void
  pop: () => void
  popAll: () => void
}
export const NavContext = createContext<NavApi>({ push: () => {}, pop: () => {}, popAll: () => {} })
export const useNav = () => useContext(NavContext)

export function useNavStack() {
  const [stack, setStack] = useState<{ key: number; node: ReactNode; closing?: boolean }[]>([])
  const seq = useRef(0)
  const api: NavApi = {
    push: (node) => setStack((s) => [...s, { key: ++seq.current, node }]),
    pop: () => {
      setStack((s) => s.map((p, i) => (i === s.length - 1 ? { ...p, closing: true } : p)))
      setTimeout(() => setStack((s) => s.slice(0, -1)), 220)
    },
    popAll: () => setStack([]),
  }
  return { stack, api }
}

export function Panel({ children, closing }: { children: ReactNode; closing?: boolean }) {
  return <div className={`panel${closing ? ' closing' : ''}`}>{children}</div>
}

export function PanelHeader({ title, onBack, right, backLabel = 'Back' }: { title: string; onBack?: () => void; right?: ReactNode; backLabel?: string }) {
  const nav = useNav()
  return (
    <header className="panel-header">
      <button className="link-btn" onClick={onBack ?? nav.pop} aria-label={backLabel}>
        <Icon name="chevron-left" /> {backLabel}
      </button>
      <h1>{title}</h1>
      <div className="panel-header-right">{right}</div>
    </header>
  )
}

// ---------- Icons (hand-drawn, 24px grid, stroke) ----------

const PATHS: Record<string, string> = {
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 11a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 2 2.5 2 4 1-1 1-4 1-7z',
  foot: 'M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM6 15h4v2a2 2 0 0 1-4 0zM16 7c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM14 19h4v.5a2 2 0 0 1-4 0z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  book: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM5 16a4 4 0 0 1 4-4h10',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gear: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  check: 'M5 12l5 5 9-10',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  sync: 'M20 8a8 8 0 0 0-15-2M4 4v4h4M4 16a8 8 0 0 0 15 2M20 20v-4h-4',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4',
  leaf: 'M5 19C5 9 11 5 20 4c-1 9-5 15-15 15zM5 19l8-8',
}

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  )
}

// ---------- Data viz ----------

export function Ring({ value, max, size = 168, stroke = 14, color = 'var(--kcal)', overOk = false, children }: { value: number; max: number; size?: number; stroke?: number; color?: string; overOk?: boolean; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = !overOk && max > 0 && value > max
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? 'var(--over)' : color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color, limit }: { value: number; max: number; color: string; limit?: boolean }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = limit && value > max
  return (
    <div className="bar">
      <div className="bar-fill" style={{ width: `${pct * 100}%`, background: over ? 'var(--over)' : color }} />
    </div>
  )
}

// ---------- Inputs ----------

export function NumberInput({ value, onChange, placeholder, autoFocus, step = 'any', className }: { value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; autoFocus?: boolean; step?: string; className?: string }) {
  const [text, setText] = useState(value == null ? '' : String(round(value)))
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      setText(value == null ? '' : String(round(value)))
      last.current = value
    }
  }, [value])
  return (
    <input
      className={className ?? 'input'}
      type="text"
      inputMode="decimal"
      step={step}
      value={text}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        setText(t)
        const v = t.trim() === '' ? undefined : Number(t)
        if (v === undefined || Number.isFinite(v)) {
          last.current = v
          onChange(v)
        }
      }}
    />
  )
}

function round(v: number) {
  return Math.round(v * 100) / 100
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.key} role="tab" aria-selected={o.key === value} className={o.key === value ? 'on' : ''} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

// ---------- Toast ----------

let toastFn: ((msg: string) => void) | null = null
export function toast(msg: string) {
  toastFn?.(msg)
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    toastFn = (m) => {
      setMsg(m)
      clearTimeout(t.current)
      t.current = setTimeout(() => setMsg(null), 2200)
    }
    return () => {
      toastFn = null
    }
  }, [])
  return msg ? <div className="toast">{msg}</div> : null
}
