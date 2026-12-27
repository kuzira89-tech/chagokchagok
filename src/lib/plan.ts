import type { AccountKind, Profile } from './types'
import { RISKS } from './presets'
import { TAX } from './tax'

const MAN = 10_000
const floorMan = (won: number) => Math.floor(won / MAN) * MAN

/** 비상금 목표: 생활비 몇 달 치 */
export const EMERGENCY_MONTHS = 3

// 연 한도를 12달로 나눈 금액 (만원 단위로 내림)
const PENSION_MONTHLY = floorMan(TAX.pensionLimit / 12)
const IRP_MONTHLY = floorMan((TAX.pensionIrpLimit - TAX.pensionLimit) / 12)
const ISA_MONTHLY = floorMan(TAX.isaYearLimit / 12)

export interface Plan {
  /** 1 = 비상금 만드는 중, 2 = 비상금을 다 모은 뒤, 3 = ISA 한 계좌 한도까지 채운 뒤 */
  stage: 1 | 2 | 3
  emergencyTarget: number
  /** 계좌별로 매달 넣을 금액 (원) */
  lines: Record<AccountKind, number>
}

export function emergencyTarget(profile: Profile): number {
  return Math.max(profile.monthlyPay - profile.monthlySaving, 0) * EMERGENCY_MONTHS
}

/** isaPaid: 지금 ISA 계좌에 지금까지 넣은 돈 */
export function stageFor(profile: Profile, emergencyBalance: number, isaPaid = 0): Plan['stage'] {
  if (emergencyBalance < emergencyTarget(profile)) return 1
  // 한 달 치가 더 들어갈 자리가 없으면 ISA를 건너뛴다
  return isaPaid + buildPlan(profile, 2).lines.isa > TAX.isaTotalLimit ? 3 : 2
}

/**
 * 매달 모을 금액을 계좌별로 나눈다.
 * 1단계: 연금 계좌에 세액공제 한도만큼(단, 모을 금액의 절반까지만) 넣고 나머지는 비상금.
 * 2단계: 연금 계좌 → ISA 순으로 한도까지 채우고, 남는 돈은 투자성향 비율대로
 *        주식 계좌와 목돈 통장에 나눈다.
 * 3단계: 2단계에서 ISA만 건너뛴다.
 */
export function buildPlan(profile: Profile, stage: Plan['stage']): Plan {
  const saving = profile.monthlySaving
  const lines: Record<AccountKind, number> = { emergency: 0, pension: 0, irp: 0, isa: 0, lump: 0, stock: 0 }

  const pensionCap = stage === 1 ? floorMan(saving / 2) : saving
  lines.pension = Math.min(PENSION_MONTHLY, pensionCap)
  lines.irp = Math.min(IRP_MONTHLY, pensionCap - lines.pension)
  let rest = saving - lines.pension - lines.irp

  if (stage === 1) {
    lines.emergency = rest
  } else {
    if (stage === 2) lines.isa = Math.min(ISA_MONTHLY, rest)
    rest -= lines.isa
    lines.stock = floorMan(rest * RISKS[profile.risk].stockRatio)
    lines.lump = rest - lines.stock
  }
  return { stage, emergencyTarget: emergencyTarget(profile), lines }
}
