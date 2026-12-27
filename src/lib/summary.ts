import { ACCOUNT_KINDS, isInvest, type Account, type AppState, type Holding, type Prices } from './types'
import { isaSaving, pensionCredit } from './tax'

export function holdingValue(holding: Holding, prices: Prices | null): number {
  return (prices?.items[holding.code]?.price ?? 0) * holding.qty
}

/** 계좌의 지금 가치: 현금 + 보유 상품 평가액 */
export function accountValue(account: Account, prices: Prices | null): number {
  return account.cash + account.holdings.reduce((sum, h) => sum + holdingValue(h, prices), 0)
}

/** 지금까지 넣은 돈 */
export function principal(account: Account): number {
  return account.deposits.reduce((sum, d) => sum + d.amount, 0)
}

/** 그 해에 넣은 돈 */
export function paidIn(account: Account, year: string): number {
  return account.deposits.filter((d) => d.date.startsWith(year)).reduce((sum, d) => sum + d.amount, 0)
}

export interface Summary {
  /** 모든 계좌의 지금 가치 */
  total: number
  /** 투자 계좌에서 불어난 돈 (가치 − 넣은 돈). 해지한 ISA에서 불어난 돈도 들어 있다 */
  profit: number
  /** 올해 세액공제 대상이 된 연금 납입액 */
  creditBase: number
  /** 올해 연금 세액공제 */
  creditThisYear: number
  /** 지금까지 받은(받을) 연금 세액공제 합계 */
  creditAllYears: number
  isaPaidThisYear: number
  /** ISA 수익에서 아낀 세금 (추정) */
  isaSaved: number
  /** 덤으로 생긴 돈 = 연금 세액공제 + 불어난 돈. ISA에서 아낀 세금은 불어난 돈 안에 이미 들어 있어 더하지 않는다 */
  bonus: number
}

export function summarize(state: AppState, prices: Prices | null, year: string): Summary {
  const { accounts } = state
  const salary = state.profile?.salary ?? 0

  let total = 0
  let profit = state.realized
  for (const kind of ACCOUNT_KINDS) {
    const value = accountValue(accounts[kind], prices)
    total += value
    if (isInvest(kind)) profit += value - principal(accounts[kind])
  }

  const years = new Set([...accounts.pension.deposits, ...accounts.irp.deposits].map((d) => d.date.slice(0, 4)))
  let creditAllYears = 0
  for (const y of years) {
    creditAllYears += pensionCredit(salary, paidIn(accounts.pension, y), paidIn(accounts.irp, y)).credit
  }
  const thisYear = pensionCredit(salary, paidIn(accounts.pension, year), paidIn(accounts.irp, year))
  const isaSaved = isaSaving(salary, accountValue(accounts.isa, prices) - principal(accounts.isa))

  return {
    total,
    profit,
    creditBase: thisYear.base,
    creditThisYear: thisYear.credit,
    creditAllYears,
    isaPaidThisYear: paidIn(accounts.isa, year),
    isaSaved,
    bonus: creditAllYears + profit,
  }
}
