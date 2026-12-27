export type AccountKind = 'emergency' | 'pension' | 'irp' | 'isa' | 'lump' | 'stock'

export const ACCOUNT_KINDS: AccountKind[] = ['emergency', 'pension', 'irp', 'isa', 'lump', 'stock']

export const ACCOUNT_NAMES: Record<AccountKind, string> = {
  emergency: '비상금 통장',
  pension: '연금저축',
  irp: 'IRP',
  isa: 'ISA',
  lump: '목돈 통장',
  stock: '주식 계좌',
}

/** 상품을 사서 담는 계좌인지 (비상금·목돈 통장은 현금만 둔다) */
export const isInvest = (kind: AccountKind) => kind !== 'emergency' && kind !== 'lump'

export interface Deposit {
  id: string
  /** YYYY-MM-DD */
  date: string
  amount: number
}

export interface Holding {
  code: string
  qty: number
}

export interface Account {
  opened: boolean
  /** 예금 잔액 또는 예수금 (원) */
  cash: number
  holdings: Holding[]
  deposits: Deposit[]
  /** 가입할 때 정한 만기일 YYYY-MM-DD. ISA만 쓴다 */
  maturity?: string
}

export type Risk = 'stable' | 'balanced' | 'growth'
export type Mode = 'simple' | 'ratio'

export interface Profile {
  /** 연봉(세전, 원) */
  salary: number
  /** 월 실수령액 (원) */
  monthlyPay: number
  /** 매달 모을 금액 (원) */
  monthlySaving: number
  risk: Risk
  mode: Mode
  /** 태어난 해. 이 질문이 생기기 전에 시작한 데이터에는 없다 */
  birthYear?: number
}

export interface AppState {
  version: 1
  profile: Profile | null
  accounts: Record<AccountKind, Account>
  xp: number
  /** 'YYYY-MM' → 그 달에 도장 찍은 할 일 id */
  done: Record<string, string[]>
  /** 매달 할 일을 전부 끝낸 달 */
  fullMonths: string[]
  /** 이번 달 플랜 단계. 달이 바뀔 때만 다시 정한다. */
  stage: 1 | 2 | 3
  stageMonth: string
  /** 자동이체를 걸어 둔 단계 (0 = 아직 안 걸었음) */
  autoStage: number
  /** 해지한 ISA에서 불어난 돈 (받은 돈 − 넣은 돈). 새 ISA로 다시 시작할 때 남겨 둔다 */
  realized: number
  /** 미래 탭에서 고른 가정 수익률 (연 %) */
  rate: number
}

export interface Prices {
  /** 시세 기준일 YYYY-MM-DD */
  asOf: string
  /** 개발용 샘플 시세인지 */
  sample?: boolean
  /** 시세를 받아 온 곳. 이용 조건에 따라 가격과 함께 보여 준다 */
  source?: string
  items: Record<string, { name: string; price: number }>
}
