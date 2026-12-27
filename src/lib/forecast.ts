import { ACCOUNT_KINDS, isInvest, type AccountKind, type AppState, type Prices } from './types'
import { buildPlan, stageFor } from './plan'
import { isaSaving, pensionCredit } from './tax'
import { accountValue, paidIn, principal } from './summary'

/** 만으로 이 나이가 되는 해의 12월까지 모으는 것으로 계산한다 */
export const GOAL_AGE = 60

/**
 * 미래 탭의 가정 수익률 (연 %). 앱 제작자가 2026-12-28에 확정했다.
 * 처음 값은 4이고 0부터 8까지 1씩 직접 고른다. 고른 값보다 1%p 낮을 때와 높을 때를 함께 보여 준다.
 */
export const RATE = { min: 0, max: 8, initial: 4 }

export function isBirthYear(year: number | null, today: string): year is number {
  return !!year && year >= 1900 && year <= Number(today.slice(0, 4))
}

export interface ForecastPoint {
  /** 지금부터 몇 달 뒤인지 */
  month: number
  year: number
  /** 그 해에 되는 만 나이 */
  age: number
  /** 지금 모은 돈 + 그때까지 넣은 돈 */
  paid: number
  /** 모든 통장을 합친 돈 */
  total: number
}

export interface Forecast {
  /** 만 60세가 되는 해 */
  endYear: number
  /** 다음 달부터 그 해 12월까지 남은 달 수 */
  months: number
  /** 지금 모은 돈 */
  now: number
  /** 앞으로 넣을 돈 */
  toPay: number
  /** 지금, 그리고 해마다 12월 */
  points: ForecastPoint[]
  /** 마지막 달에 모든 통장을 합친 돈 */
  total: number
  /** 앞으로 불어나는 돈 */
  growth: number
  /** 앞으로 돌려받는 연금 세액공제 */
  credit: number
  /** 마지막 달의 ISA에서 불어나 있는 돈으로 본, ISA에서 아끼는 세금 (추정) */
  isaSaved: number
}

/**
 * 지금 가진 돈에서 시작해, 다음 달부터 만 60세가 되는 해의 12월까지 매달 플랜대로 넣는다고 보고 계산한다.
 * 투자 계좌의 돈만 해마다 rate%씩 불어나고, 넣는 돈은 그달 끝에 들어간다. 비상금·목돈 통장의 이자는 넣지 않는다.
 * 연봉, 매달 모을 금액, 세법은 끝까지 지금과 같다고 본다. 태어난 해를 모르거나 남은 달이 없으면 null.
 */
export function forecast(state: AppState, prices: Prices | null, today: string, rate: number): Forecast | null {
  const profile = state.profile
  if (!profile?.birthYear) return null
  const { birthYear, salary, monthlySaving } = profile
  const [thisYear, thisMonth] = today.split('-').map(Number)
  const endYear = birthYear + GOAL_AGE
  const months = (endYear - thisYear) * 12 + 12 - thisMonth
  if (months <= 0) return null

  const { accounts } = state
  const value = {} as Record<AccountKind, number>
  for (const kind of ACCOUNT_KINDS) value[kind] = accountValue(accounts[kind], prices)
  const sum = () => ACCOUNT_KINDS.reduce((total, kind) => total + value[kind], 0)

  const now = sum()
  const points: ForecastPoint[] = [{ month: 0, year: thisYear, age: thisYear - birthYear, paid: now, total: now }]
  const monthly = (1 + rate / 100) ** (1 / 12)
  let isaPaid = principal(accounts.isa)
  // 올해 연금 계좌에 이미 넣은 돈. 그 돈으로 받는 세액공제는 앞으로 받을 몫에서 뺀다
  let pension = paidIn(accounts.pension, String(thisYear))
  let irp = paidIn(accounts.irp, String(thisYear))
  let credit = thisMonth < 12 ? -pensionCredit(salary, pension, irp).credit : 0

  for (let i = 1; i <= months; i++) {
    const month = (thisMonth - 1 + i) % 12
    if (month === 0) pension = irp = 0
    const { lines } = buildPlan(profile, stageFor(profile, value.emergency, isaPaid))
    for (const kind of ACCOUNT_KINDS) {
      if (isInvest(kind)) value[kind] *= monthly
      value[kind] += lines[kind]
    }
    isaPaid += lines.isa
    pension += lines.pension
    irp += lines.irp
    if (month === 11) {
      const year = thisYear + Math.floor((thisMonth - 1 + i) / 12)
      credit += pensionCredit(salary, pension, irp).credit
      points.push({ month: i, year, age: year - birthYear, paid: now + i * monthlySaving, total: sum() })
    }
  }

  const total = sum()
  const toPay = months * monthlySaving
  return {
    endYear,
    months,
    now,
    toPay,
    points,
    total,
    growth: total - now - toPay,
    credit,
    isaSaved: isaSaving(salary, value.isa - isaPaid),
  }
}
