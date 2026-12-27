import { ACCOUNT_KINDS, type Account, type AccountKind, type AppState, type Holding, type Profile } from './types'
import { buildPlan, stageFor } from './plan'
import { RATE } from './forecast'
import { XP, buildTasks, isMonthly, type TaskType } from './quests'
import { principal } from './summary'

const KEY = 'mysisterplan:v1'

export function emptyState(): AppState {
  const accounts = {} as Record<AccountKind, Account>
  for (const kind of ACCOUNT_KINDS) accounts[kind] = { opened: false, cash: 0, holdings: [], deposits: [] }
  return {
    version: 1,
    profile: null,
    accounts,
    xp: 0,
    done: {},
    fullMonths: [],
    stage: 1,
    stageMonth: '',
    autoStage: 0,
    realized: 0,
    rate: RATE.initial,
  }
}

/** 백업 파일이나 저장된 값이 이 앱의 데이터가 맞는지 확인하고 돌려준다 */
export function parseState(text: string): AppState {
  const data = JSON.parse(text)
  if (data?.version !== 1 || !data.accounts || !ACCOUNT_KINDS.every((k) => data.accounts[k])) {
    throw new Error('이 앱의 백업 파일이 아니에요')
  }
  // 예전에 저장해서 없는 항목은 처음 값으로 채운다
  return { ...emptyState(), ...data }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return parseState(raw)
  } catch {
    // 저장된 값이 깨졌으면 새로 시작한다
  }
  return emptyState()
}

export function saveState(state: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(state))
}

export const planOf = (state: AppState) => buildPlan(state.profile!, state.stage)

/** 비상금 잔액과 ISA에 넣은 돈으로 보면, 달이 바뀔 때 될 단계 */
export const nextStage = (state: AppState) =>
  stageFor(state.profile!, state.accounts.emergency.cash, principal(state.accounts.isa))

/** 달이 바뀌었으면 이번 달 단계를 다시 정한다 */
export function rollMonth(state: AppState, month: string): void {
  if (!state.profile || state.stageMonth === month) return
  state.stage = nextStage(state)
  state.stageMonth = month
}

export function finishOnboarding(state: AppState, profile: Profile, month: string): void {
  state.profile = profile
  state.stageMonth = ''
  rollMonth(state, month)
}

function stamp(state: AppState, month: string, id: string, type: TaskType): void {
  const list = (state.done[month] ??= [])
  if (list.includes(id)) return
  list.push(id)
  state.xp += XP[type]
  const monthly = buildTasks(state, planOf(state), month).filter(isMonthly)
  if (monthly.every((t) => t.done) && !state.fullMonths.includes(month)) state.fullMonths.push(month)
}

export function completeOpen(state: AppState, month: string, kind: AccountKind): void {
  state.accounts[kind].opened = true
  stamp(state, month, `open:${kind}`, 'open')
}

export function completeAuto(state: AppState, month: string): void {
  state.autoStage = state.stage
  stamp(state, month, `auto:${state.stage}`, 'auto')
}

/** 넣은 돈을 기록하고 잔액에 더한다 */
export function addDeposit(state: AppState, kind: AccountKind, date: string, amount: number): void {
  const account = state.accounts[kind]
  // crypto.randomUUID는 https에서만 되므로, 집 와이파이(http)로 시험할 때도 되도록 직접 만든다
  account.deposits.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, date, amount })
  account.cash += amount
}

export function completeDeposit(state: AppState, month: string, date: string, kind: AccountKind, amount: number): void {
  addDeposit(state, kind, date, amount)
  stamp(state, month, `deposit:${kind}`, 'deposit')
}

/** 계좌의 보유 상품과 잔액을 증권 앱에 보이는 대로 고쳐 적는다 */
export function setHoldings(state: AppState, kind: AccountKind, holdings: Holding[], cash: number): void {
  const account = state.accounts[kind]
  account.holdings = holdings.filter((h) => h.qty > 0)
  account.cash = cash
}

export function completeBuy(state: AppState, month: string, kind: AccountKind, holdings: Holding[], cash: number): void {
  setHoldings(state, kind, holdings, cash)
  stamp(state, month, `buy:${kind}`, 'buy')
}

/**
 * ISA를 해지하고 새로 만들었을 때. 지난 계좌에서 불어난 돈(받은 돈 − 넣은 돈)은 남겨 두고,
 * 잔액·가진 상품·넣은 돈 기록·만기일은 새 계좌에 맞게 비운다. 플랜은 다음 달에 rollMonth가 다시 정한다.
 */
export function restartIsa(state: AppState, payout: number): void {
  state.realized += payout - principal(state.accounts.isa)
  state.accounts.isa = { opened: true, cash: 0, holdings: [], deposits: [] }
}
