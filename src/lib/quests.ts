import { ACCOUNT_KINDS, isInvest, type AccountKind, type AppState } from './types'
import type { Plan } from './plan'

export type TaskType = 'open' | 'auto' | 'deposit' | 'buy'

export interface Task {
  id: string
  type: TaskType
  kind?: AccountKind
  /** 넣거나 살 금액 (원). open·auto는 0 */
  amount: number
  done: boolean
}

export const XP: Record<TaskType, number> = { open: 20, auto: 30, deposit: 10, buy: 10 }
export const XP_PER_LEVEL = 100

export const levelOf = (xp: number) => Math.floor(xp / XP_PER_LEVEL) + 1

/** 'YYYY-MM' 한 달 전 */
export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** 이번 달에 보여줄 할 일. 한 번만 하는 일(계좌 만들기, 자동이체)이 먼저 온다. */
export function buildTasks(state: AppState, plan: Plan, month: string): Task[] {
  const done = new Set(state.done[month] ?? [])
  const tasks: Task[] = []

  for (const kind of ACCOUNT_KINDS) {
    const id = `open:${kind}`
    const opened = state.accounts[kind].opened
    // 이미 만든 계좌는 이번 달에 만든 것만 도장과 함께 남겨 둔다
    if (!opened || done.has(id)) tasks.push({ id, type: 'open', kind, amount: 0, done: opened })
  }

  const autoId = `auto:${plan.stage}`
  const autoSet = state.autoStage === plan.stage
  if (!autoSet || done.has(autoId)) tasks.push({ id: autoId, type: 'auto', amount: 0, done: autoSet })

  for (const kind of ACCOUNT_KINDS) {
    const amount = plan.lines[kind]
    if (amount <= 0) continue
    tasks.push({ id: `deposit:${kind}`, type: 'deposit', kind, amount, done: done.has(`deposit:${kind}`) })
    if (isInvest(kind)) {
      tasks.push({ id: `buy:${kind}`, type: 'buy', kind, amount, done: done.has(`buy:${kind}`) })
    }
  }
  return tasks
}

export const isMonthly = (task: Task) => task.type === 'deposit' || task.type === 'buy'

/** 매달 할 일을 빠짐없이 끝낸 달이 지금까지 몇 달 이어졌는지 */
export function streak(fullMonths: string[], current: string): number {
  const full = new Set(fullMonths)
  let month = full.has(current) ? current : prevMonth(current)
  let count = 0
  while (full.has(month)) {
    count++
    month = prevMonth(month)
  }
  return count
}
