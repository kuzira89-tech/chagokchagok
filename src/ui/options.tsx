import { ACCOUNT_KINDS, ACCOUNT_NAMES, type Mode, type Risk } from '../lib/types'
import type { Plan } from '../lib/plan'
import { RISKS } from '../lib/presets'
import { man } from '../lib/format'

export const RISK_OPTIONS = (Object.keys(RISKS) as Risk[]).map((value) => ({
  value,
  title: RISKS[value].name,
  line: RISKS[value].line,
}))

export const MODE_OPTIONS: { value: Mode; title: string; line: string }[] = [
  { value: 'simple', title: '간단하게', line: '알아서 나눠 담아 주는 펀드(TDF) 하나만 사요' },
  { value: 'ratio', title: '비율대로', line: '주식 ETF와 채권 ETF 두 가지를 비율에 맞춰 사요' },
]

/** 계좌별로 매달 넣을 금액 목록 */
export function PlanLines({ plan }: { plan: Plan }) {
  return (
    <ul className="lines">
      {ACCOUNT_KINDS.filter((kind) => plan.lines[kind] > 0).map((kind) => (
        <li key={kind}>
          <span>{ACCOUNT_NAMES[kind]}</span>
          <b>{man(plan.lines[kind])}</b>
        </li>
      ))}
    </ul>
  )
}
