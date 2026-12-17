import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_GOALS, entryTotal, type Entry, type Goals } from './db'
import { shiftDate, today } from './dates'
import { sum, type Nutrients } from './nutrients'

export function useGoals(): Goals {
  return useLiveQuery(() => db.prefs.get('goals'), []) ?? DEFAULT_GOALS
}

export function useEntries(date: string): Entry[] {
  return useLiveQuery(() => db.entries.where('date').equals(date).filter((e) => !e.deleted).sortBy('createdAt'), [date]) ?? []
}

export function totals(entries: Entry[]): Nutrients {
  return sum(entries.map(entryTotal))
}

export function useSteps(date: string): number | undefined {
  return useLiveQuery(async () => {
    const s = await db.steps.get(date)
    return s && !s.deleted ? s.steps : undefined
  }, [date])
}

export function useActive(date: string): number | undefined {
  return useLiveQuery(async () => {
    const s = await db.steps.get(date)
    return s && !s.deleted ? s.active : undefined
  }, [date])
}

/** Calorie target for a day: base goal plus the chosen share of active calories burned. */
export function useDayKcal(date: string): { goal: number; base: number; active: number; added: number } {
  const goals = useGoals()
  const active = useActive(date) ?? 0
  const pct = goals.activePct ?? 100
  const added = Math.round((active * pct) / 100)
  return { goal: goals.kcal + added, base: goals.kcal, active, added }
}

/**
 * Count consecutive days ending today that satisfy `ok`.
 * Today not yet done does not break the streak: it counts from yesterday instead.
 */
export function streakFrom(days: Set<string>, from = today()): { current: number; alive: boolean } {
  let d = from
  let alive = true
  if (!days.has(d)) {
    alive = false
    d = shiftDate(d, -1)
  }
  let n = 0
  while (days.has(d)) {
    n++
    d = shiftDate(d, -1)
  }
  return { current: n, alive }
}

export function longest(days: Set<string>): number {
  const sorted = [...days].sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of sorted) {
    run = prev && shiftDate(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export interface Streaks {
  log: { current: number; alive: boolean; best: number }
  steps: { current: number; alive: boolean; best: number }
  loggedDays: Set<string>
}

export function useStreaks(): Streaks | undefined {
  return useLiveQuery(async () => {
    const goals = (await db.prefs.get('goals')) ?? DEFAULT_GOALS
    const logged = new Set<string>()
    await db.entries.each((e) => {
      if (!e.deleted) logged.add(e.date)
    })
    const stepDays = new Set<string>()
    await db.steps.each((s) => {
      if (!s.deleted && s.steps >= goals.steps) stepDays.add(s.date)
    })
    return {
      log: { ...streakFrom(logged), best: longest(logged) },
      steps: { ...streakFrom(stepDays), best: longest(stepDays) },
      loggedDays: logged,
    }
  }, [])
}
