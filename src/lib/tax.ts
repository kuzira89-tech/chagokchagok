import { localDate } from './format'

/**
 * 2026년 귀속 기준이며 2027년에도 동일 (2026년 세법개정 2027.1.1 시행분 확인).
 * 세율은 지방소득세 포함.
 * 출처: 국세청 연금계좌 세액공제 안내, 국회예산정책처 2026년 개정세법 보고서.
 */
export const TAX = {
  /** 연금저축만으로 공제받는 한도 */
  pensionLimit: 6_000_000,
  /** 연금저축 + IRP 합산 공제 한도 */
  pensionIrpLimit: 9_000_000,
  /** 총급여가 이 금액 이하이면 높은 공제율 */
  creditSalaryLine: 55_000_000,
  creditRateHigh: 0.165,
  creditRateLow: 0.132,
  isaYearLimit: 20_000_000,
  /** ISA 한 계좌에 넣을 수 있는 총액. 해지하고 새로 가입해야 다시 생긴다 */
  isaTotalLimit: 100_000_000,
  /** ISA 비과세 한도: 일반형 / 서민형 */
  isaTaxFree: 2_000_000,
  isaTaxFreeLowIncome: 4_000_000,
  /** 총급여가 이 금액 이하이면 서민형 */
  isaLowIncomeLine: 50_000_000,
  /** ISA 비과세 한도 초과분 분리과세 */
  isaRate: 0.099,
  /** 일반 계좌의 배당소득세 */
  normalRate: 0.154,
  /** IRP에서 주식형 같은 위험자산에 넣을 수 있는 최대 비율 */
  irpRiskCap: 0.7,
}

export function creditRate(salary: number): number {
  return salary <= TAX.creditSalaryLine ? TAX.creditRateHigh : TAX.creditRateLow
}

/** 한 해 동안 연금저축과 IRP에 넣은 금액으로 받는 세액공제 */
export function pensionCredit(salary: number, pensionPaid: number, irpPaid: number) {
  const base = Math.min(Math.min(pensionPaid, TAX.pensionLimit) + irpPaid, TAX.pensionIrpLimit)
  return { base, credit: Math.round(base * creditRate(salary)) }
}

/**
 * ISA에서 난 수익을 일반 계좌에서 냈다면 물었을 세금과의 차이 (추정).
 * 수익 전체가 과세 대상이라고 가정한다. 국내 주식형 ETF의 매매차익처럼
 * 일반 계좌에서도 세금이 없는 수익은 실제 효과가 더 작다.
 */
export function isaSaving(salary: number, gain: number): number {
  if (gain <= 0) return 0
  const taxFree = salary <= TAX.isaLowIncomeLine ? TAX.isaTaxFreeLowIncome : TAX.isaTaxFree
  const normalTax = gain * TAX.normalRate
  const isaTax = Math.max(gain - taxFree, 0) * TAX.isaRate
  return Math.round(normalTax - isaTax)
}

/**
 * ISA 만기를 챙겨야 할 때인지. 만기 연장은 만기 3개월 전부터 하루 전까지만 신청할 수 있다.
 * 'soon' = 연장을 신청할 수 있는 기간, 'due' = 만기일이 됐거나 지남.
 */
export function maturityAlert(maturity: string | undefined, today: string): 'soon' | 'due' | null {
  if (!maturity) return null
  if (today >= maturity) return 'due'
  const [y, m, d] = maturity.split('-').map(Number)
  // 석 달 전에 같은 날짜가 없으면 (5월 31일 → 2월 31일) 그 달의 마지막 날부터로 본다
  const lastDay = new Date(y, m - 3, 0).getDate()
  return today >= localDate(new Date(y, m - 1 - 3, Math.min(d, lastDay))) ? 'soon' : null
}
