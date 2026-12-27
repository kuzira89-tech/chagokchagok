import { useState } from 'react'
import type { Mode, Profile, Risk } from '../lib/types'
import { buildPlan, stageFor } from '../lib/plan'
import { GOAL_AGE, isBirthYear } from '../lib/forecast'
import { pensionCredit } from '../lib/tax'
import { man, won } from '../lib/format'
import { Choices, NumberField } from './fields'
import { MODE_OPTIONS, PlanLines, RISK_OPTIONS } from './options'

const MAN = 10_000
const QUESTIONS = 6

/** 처음 한 번, 여섯 가지를 물어보고 플랜을 만든다 */
export function Onboarding({ today, onDone }: { today: string; onDone: (profile: Profile) => void }) {
  const [step, setStep] = useState(0)
  const [birthYear, setBirthYear] = useState<number | null>(null)
  // 금액은 만원 단위로 받는다
  const [salary, setSalary] = useState<number | null>(null)
  const [pay, setPay] = useState<number | null>(null)
  const [saving, setSaving] = useState<number | null>(null)
  const [risk, setRisk] = useState<Risk | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)

  const valid = [
    true,
    isBirthYear(birthYear, today),
    !!salary,
    !!pay,
    !!saving && !!pay && saving <= pay,
    risk !== null,
    mode !== null,
  ][step]

  const next = () => {
    // 모을 금액은 월급의 40%를 먼저 제안한다
    if (step === 3 && saving === null && pay) setSaving(Math.round((pay * 0.4) / 10) * 10)
    setStep(step + 1)
  }

  if (step === 0) {
    return (
      <main className="onboard">
        <h1>매달 할 일만 따라 하면 돈이 모여요</h1>
        <p>여섯 가지만 알려 주세요. 어느 통장에 얼마를 넣을지 정해 드려요.</p>
        <p className="fine">입력한 내용은 이 폰에만 저장돼요.</p>
        <button className="btn btn-wide" onClick={next}>
          시작하기
        </button>
      </main>
    )
  }

  if (step > QUESTIONS) {
    const profile: Profile = {
      salary: salary! * MAN,
      monthlyPay: pay! * MAN,
      monthlySaving: saving! * MAN,
      risk: risk!,
      mode: mode!,
      birthYear: birthYear!,
    }
    const first = buildPlan(profile, stageFor(profile, 0))
    const later = buildPlan(profile, 2)
    const credit = pensionCredit(profile.salary, later.lines.pension * 12, later.lines.irp * 12)
    return (
      <main className="onboard">
        <h1>플랜이 준비됐어요</h1>
        {first.stage === 1 ? (
          <>
            <p>먼저 비상금 {man(first.emergencyTarget)}을 모아요. 그동안은 매달 이렇게 넣어요.</p>
            <PlanLines plan={first} />
            <p>비상금을 다 모으면 이렇게 바뀌어요.</p>
            <PlanLines plan={later} />
          </>
        ) : (
          <>
            <p>매달 이렇게 넣어요.</p>
            <PlanLines plan={later} />
          </>
        )}
        {credit.credit > 0 && (
          <p>
            연금 계좌에 1년 동안 {man(credit.base)}을 넣으면 연말정산에서 {won(credit.credit)}을 돌려받아요.
          </p>
        )}
        <button className="btn btn-wide" onClick={() => onDone(profile)}>
          이 플랜으로 시작하기
        </button>
        <button className="link" onClick={() => setStep(QUESTIONS)}>
          이전
        </button>
      </main>
    )
  }

  return (
    <form
      className="onboard"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) next()
      }}
    >
      <p className="step" aria-label={`${QUESTIONS}개 중 ${step}번째 질문`}>
        {step} / {QUESTIONS}
      </p>
      {step === 1 && (
        <>
          <h1>몇 년에 태어났나요?</h1>
          <NumberField
            label="태어난 해"
            unit="년"
            plain
            value={birthYear}
            onChange={setBirthYear}
            hint={
              isBirthYear(birthYear, today)
                ? `만 ${GOAL_AGE}세가 되는 ${birthYear + GOAL_AGE}년까지 모으면 얼마가 되는지 보여 드려요`
                : '예: 1990'
            }
            autoFocus
          />
        </>
      )}
      {step === 2 && (
        <>
          <h1>연봉은 얼마인가요?</h1>
          <NumberField
            label="연봉 (세금 떼기 전)"
            unit="만원"
            value={salary}
            onChange={setSalary}
            hint="돌려받을 세금을 계산하는 데만 써요"
            autoFocus
          />
        </>
      )}
      {step === 3 && (
        <>
          <h1>매달 통장에 들어오는 월급은 얼마인가요?</h1>
          <NumberField label="월급 (세금 뗀 뒤)" unit="만원" value={pay} onChange={setPay} autoFocus />
        </>
      )}
      {step === 4 && (
        <>
          <h1>매달 얼마를 모을까요?</h1>
          <NumberField
            label="매달 모을 금액"
            unit="만원"
            value={saving}
            onChange={setSaving}
            hint={
              !saving
                ? undefined
                : saving > pay!
                  ? '월급보다 많이 모을 수는 없어요'
                  : `생활비로 ${man((pay! - saving) * MAN)}이 남아요. 대출 이자와 월세도 여기서 내요.`
            }
            autoFocus
          />
        </>
      )}
      {step === 5 && (
        <>
          <h1>투자한 돈이 줄어들면 어떨 것 같나요?</h1>
          <Choices label="투자 성향" value={risk} options={RISK_OPTIONS} onChange={setRisk} />
        </>
      )}
      {step === 6 && (
        <>
          <h1>투자 상품은 어떻게 고를까요?</h1>
          <Choices label="투자 방식" value={mode} options={MODE_OPTIONS} onChange={setMode} />
        </>
      )}
      <button type="submit" className="btn btn-wide" disabled={!valid}>
        다음
      </button>
      <button type="button" className="link" onClick={() => setStep(step - 1)}>
        이전
      </button>
    </form>
  )
}
