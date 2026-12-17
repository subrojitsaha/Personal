export function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function today(): string {
  return toISODate(new Date())
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function shiftDate(s: string, days: number): string {
  const d = parseISODate(s)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export function friendlyDate(s: string): string {
  const t = today()
  if (s === t) return 'Today'
  if (s === shiftDate(t, -1)) return 'Yesterday'
  if (s === shiftDate(t, 1)) return 'Tomorrow'
  return parseISODate(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function weekdayShort(s: string): string {
  return parseISODate(s).toLocaleDateString(undefined, { weekday: 'narrow' })
}
