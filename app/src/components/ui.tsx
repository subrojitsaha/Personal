import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

// ---------- Navigation: a stack of full-screen panels and bottom sheets ----------

interface NavApi {
  push: (node: ReactNode, opts?: { sheet?: boolean }) => void
  pop: () => void
  popAll: () => void
}
export const NavContext = createContext<NavApi>({ push: () => {}, pop: () => {}, popAll: () => {} })
export const useNav = () => useContext(NavContext)

export interface StackItem {
  key: number
  node: ReactNode
  sheet?: boolean
  closing?: boolean
}

export function useNavStack() {
  const [stack, setStack] = useState<StackItem[]>([])
  const seq = useRef(0)
  const api: NavApi = {
    push: (node, opts) => setStack((s) => [...s, { key: ++seq.current, node, sheet: opts?.sheet }]),
    pop: () => {
      setStack((s) => s.map((p, i) => (i === s.length - 1 ? { ...p, closing: true } : p)))
      setTimeout(() => setStack((s) => s.slice(0, -1)), 240)
    },
    popAll: () => {
      setStack((s) => s.map((p) => ({ ...p, closing: true })))
      setTimeout(() => setStack([]), 240)
    },
  }
  return { stack, api }
}

export function Panel({ children, closing }: { children: ReactNode; closing?: boolean }) {
  useScrollLock()
  return <div className={`panel${closing ? ' closing' : ''}`}>{children}</div>
}

let locks = 0
let lockedY = 0
/** Freeze the page behind a sheet. iOS ignores overflow:hidden on body, so pin it in place instead. */
function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) {
      lockedY = window.scrollY
      const b = document.body.style
      b.position = 'fixed'
      b.top = `-${lockedY}px`
      b.left = '0'
      b.right = '0'
    }
    return () => {
      if (--locks === 0) {
        const b = document.body.style
        b.position = ''
        b.top = ''
        b.left = ''
        b.right = ''
        window.scrollTo(0, lockedY)
      }
    }
  }, [])
}

/** Bottom sheet. Drag the handle (or the top of the sheet) down to close. */
export function Sheet({ children, closing }: { children: ReactNode; closing?: boolean }) {
  const nav = useNav()
  useScrollLock()
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return
    drag.current.dy = Math.max(0, e.clientY - drag.current.y)
    ref.current.style.transition = 'none'
    ref.current.style.transform = `translateY(${drag.current.dy}px)`
  }
  const onUp = () => {
    if (!drag.current || !ref.current) return
    const { dy } = drag.current
    drag.current = null
    ref.current.style.transition = ''
    ref.current.style.transform = ''
    if (dy > 90) nav.pop()
  }
  return (
    <div className={`sheet-wrap${closing ? ' closing' : ''}`}>
      <div className="sheet-scrim" onClick={nav.pop} />
      <div className="sheet" ref={ref} role="dialog" aria-modal>
        <div className="sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span />
        </div>
        {children}
      </div>
    </div>
  )
}

export function PanelHeader({ title, onBack, right, backLabel = 'Back' }: { title: ReactNode; onBack?: () => void; right?: ReactNode; backLabel?: string }) {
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

/** Animate a number towards its new value, so changes read as changes. */
export function useCountUp(target: number, ms = 450): number {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    if (a === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setV(target)
      return
    }
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      const cur = a + (target - a) * e
      from.current = cur
      setV(cur)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

/** Row that reveals a delete action when swiped left. */
/** Swipe right past the line to run an action, like Mail's swipe to mark read. */
export function SwipeAction({ children, label, onAction }: { children: ReactNode; label: string; onAction: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const st = useRef<{ x: number; y: number; dx: number; id: number; locked?: 'x' | 'y' } | null>(null)
  const [armed, setArmed] = useState(false)
  const T = 110
  const set = (x: number, anim: boolean) => {
    if (!ref.current) return
    ref.current.style.transition = anim ? 'transform .25s cubic-bezier(.2,.8,.2,1)' : 'none'
    ref.current.style.transform = `translateX(${x}px)`
  }
  return (
    <div className={`swipe swipe-act${armed ? ' armed' : ''}`}>
      <div className="swipe-go" aria-hidden>
        <Icon name="copy" size={18} /> {label}
      </div>
      <div
        ref={ref}
        className="swipe-face"
        onPointerDown={(e) => {
          st.current = { x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId }
        }}
        onPointerMove={(e) => {
          const s = st.current
          if (!s || s.id !== e.pointerId) return
          const dx = e.clientX - s.x
          const dy = e.clientY - s.y
          if (!s.locked && Math.abs(dx) + Math.abs(dy) > 8) {
            s.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
            if (s.locked === 'x') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          }
          if (s.locked !== 'x') return
          s.dx = Math.max(0, Math.min(T * 1.6, dx))
          set(s.dx, false)
          setArmed(s.dx > T)
        }}
        onPointerUp={() => {
          const s = st.current
          st.current = null
          set(0, true)
          setArmed(false)
          if (s?.locked === 'x' && s.dx > T) {
            navigator.vibrate?.(10)
            onAction()
          }
        }}
        onPointerCancel={() => {
          st.current = null
          set(0, true)
          setArmed(false)
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function SwipeRow({ children, onDelete, onClick }: { children: ReactNode; onDelete: () => void; onClick: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const st = useRef<{ x: number; y: number; dx: number; locked?: 'x' | 'y' } | null>(null)
  const [open, setOpen] = useState(false)
  const W = 88
  const set = (x: number, anim: boolean) => {
    if (!ref.current) return
    ref.current.style.transition = anim ? 'transform .25s cubic-bezier(.2,.8,.2,1)' : 'none'
    ref.current.style.transform = `translateX(${x}px)`
  }
  return (
    <div className="swipe">
      <button className="swipe-del" onClick={onDelete} tabIndex={open ? 0 : -1}>
        <Icon name="trash" size={18} /> Delete
      </button>
      <div
        ref={ref}
        className="swipe-face"
        onTouchStart={(e) => {
          st.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: open ? -W : 0 }
        }}
        onTouchMove={(e) => {
          const s = st.current
          if (!s) return
          const dx = e.touches[0].clientX - s.x
          const dy = e.touches[0].clientY - s.y
          if (!s.locked && Math.abs(dx) + Math.abs(dy) > 8) s.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
          if (s.locked !== 'x') return
          const base = open ? -W : 0
          s.dx = Math.min(0, Math.max(-W * 1.6, base + dx))
          set(s.dx, false)
        }}
        onTouchEnd={() => {
          const s = st.current
          st.current = null
          if (!s || s.locked !== 'x') return
          const o = s.dx < -W / 2
          setOpen(o)
          set(o ? -W : 0, true)
        }}
      >
        <button
          className="row"
          onClick={() => {
            if (open) {
              setOpen(false)
              set(0, true)
            } else onClick()
          }}
        >
          {children}
        </button>
      </div>
    </div>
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
  'chevron-down': 'M6 9l6 6 6-6',
  bookmark: 'M7 4h10v16l-5-4-5 4z',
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

/**
 * The calorie dial: a 240° arc with scale ticks, like a kitchen scale.
 * Progress fills the arc; past the goal it turns chili red.
 */
export function Dial({ value, max, size = 220, children }: { value: number; max: number; size?: number; children?: ReactNode }) {
  const sweep = 240
  const start = 90 + (360 - sweep) / 2 // degrees, 0 = right, clockwise
  const cx = size / 2
  const r = size / 2 - 18
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = max > 0 && value > max
  const pt = (deg: number, rad: number) => [cx + rad * Math.cos((deg * Math.PI) / 180), cx + rad * Math.sin((deg * Math.PI) / 180)]
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from, r)
    const [x2, y2] = pt(to, r)
    return `M${x1} ${y1} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
  }
  const ticks = Array.from({ length: 41 }, (_, i) => {
    const d = start + (sweep * i) / 40
    const major = i % 10 === 0
    const [x1, y1] = pt(d, r + 9)
    const [x2, y2] = pt(d, r + (major ? 16 : 12))
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? 'tick major' : 'tick'} />
  })
  const len = (Math.PI * r * sweep) / 180
  return (
    <div className="dial" style={{ width: size, height: size * 0.86 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {ticks}
        <path d={arc(start, start + sweep)} className="dial-track" />
        <path
          d={arc(start, start + sweep)}
          className={`dial-fill${over ? ' over' : ''}`}
          strokeDasharray={len}
          strokeDashoffset={len * (1 - pct)}
        />
      </svg>
      <div className="dial-center">{children}</div>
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

type ToastMsg = { text: string; action?: { label: string; run: () => void } }
let toastFn: ((m: ToastMsg) => void) | null = null
export function toast(text: string, action?: ToastMsg['action']) {
  toastFn?.({ text, action })
}
export function ToastHost() {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    toastFn = (m) => {
      setMsg(m)
      clearTimeout(t.current)
      t.current = setTimeout(() => setMsg(null), m.action ? 4000 : 2200)
    }
    return () => {
      toastFn = null
    }
  }, [])
  if (!msg) return null
  return (
    <div className="toast" role="status">
      <span>{msg.text}</span>
      {msg.action && (
        <button
          onClick={() => {
            msg.action!.run()
            setMsg(null)
          }}
        >
          {msg.action.label}
        </button>
      )}
    </div>
  )
}
