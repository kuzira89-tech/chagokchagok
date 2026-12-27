import { useRef, useState } from 'react'
import { ACCOUNT_KINDS, ACCOUNT_NAMES, isInvest, type AppState, type Mode, type Profile, type Risk } from '../lib/types'
import type { ViewProps } from '../App'
import { buildPlan } from '../lib/plan'
import { emptyState, nextStage, parseState } from '../lib/store'
import { RISKS, mixFor, productLink } from '../lib/presets'
import { isBirthYear } from '../lib/forecast'
import { TAX } from '../lib/tax'
import { man } from '../lib/format'
import { Choices, NumberField } from './fields'
import { MODE_OPTIONS, PlanLines, RISK_OPTIONS } from './options'
import { Sheet } from './Sheet'

const MAN = 10_000

/** 백업 파일을 공유 창으로 내보낸다. 공유를 못 쓰는 브라우저에서는 내려받는다. */
async function exportBackup(state: AppState, today: string) {
  const file = new File([JSON.stringify(state)], `차곡차곡-백업-${today}.json`, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  URL.revokeObjectURL(url)
}

export function PlanTab({ state, today, update }: ViewProps) {
  const profile = state.profile!
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const now = buildPlan(profile, state.stage)
  const later = buildPlan(profile, 2)
  // ISA를 건너뛰는 중인데, 새 ISA로 다시 시작해서 다음 달이면 플랜에 돌아오는지
  const isaBack = state.stage === 3 && nextStage(state) === 2
  const investKinds = ACCOUNT_KINDS.filter(isInvest)

  const importBackup = async (file: File) => {
    try {
      const restored = parseState(await file.text())
      if (!confirm('지금 내용을 지우고 백업 파일의 내용으로 바꿀까요?')) return
      update((s) => Object.assign(s, restored))
      setNotice('백업 파일의 내용으로 바꿨어요.')
    } catch {
      setNotice('이 앱에서 만든 백업 파일이 아니에요. 파일을 다시 골라 주세요.')
    }
  }

  return (
    <main>
      <section className="bonus">
        <h1>내 플랜</h1>
        <p>
          {state.stage === 1
            ? `비상금 ${man(now.emergencyTarget)}을 모으는 중이에요. 다 모으면 다음 달부터 ISA와 주식 계좌로 넘어가요.`
            : state.stage === 2
              ? '비상금을 다 모았어요. 세금 혜택이 있는 계좌부터 채워요.'
              : isaBack
                ? 'ISA에 다시 넣을 자리가 생겼어요. 다음 달부터 플랜에 ISA가 다시 들어가요.'
                : `ISA는 한 계좌에 ${man(TAX.isaTotalLimit)}까지만 넣을 수 있어요. 한 달 치가 더 들어갈 자리가 없어서, ISA로 가던 돈을 주식 계좌와 목돈 통장에 넣어요.`}
        </p>
      </section>

      <section className="block">
        <h2>
          매달 넣는 돈<span>모두 {man(profile.monthlySaving)}</span>
        </h2>
        <PlanLines plan={now} />
        {state.stage === 1 && (
          <>
            <h3>비상금을 다 모은 뒤</h3>
            <PlanLines plan={later} />
          </>
        )}
        {state.stage === 3 && !isaBack && (
          <p className="note">
            ISA에 더 넣으려면 해지하고 새로 만들어야 해요. 새 계좌는 3년을 다시 채워야 세금 혜택을 받아요. 새로
            만들었다면 통장 탭의 ISA에서 "새 ISA로 다시 시작하기"를 눌러요.
          </p>
        )}
      </section>

      <section className="block">
        <h2>담을 상품 예시</h2>
        <p className="note">
          {RISKS[profile.risk].name}, {profile.mode === 'simple' ? '펀드 하나로 간단하게' : '주식과 채권을 비율대로'}
        </p>
        <ul className="rows">
          {investKinds.map((kind) => (
            <li key={kind} className="row">
              <div className="row-text">
                <strong>{ACCOUNT_NAMES[kind]}</strong>
                {mixFor(kind, profile).map((item) => (
                  <span key={item.product.code}>
                    {item.product.name} {Math.round(item.ratio * 100)}%{' '}
                    <a href={productLink(item.product.code)} target="_blank" rel="noreferrer">
                      종목 보기
                    </a>
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="fine">
          상품은 이해를 돕는 예시이고 투자를 권하는 것이 아니에요. 투자한 돈은 줄어들 수 있고, 무엇을 살지는 직접
          정해야 해요.
        </p>
      </section>

      <section className="block">
        <h2>내 정보</h2>
        <ul className="lines">
          <li>
            <span>태어난 해</span>
            <b>{profile.birthYear ? `${profile.birthYear}년` : '아직 적지 않았어요'}</b>
          </li>
          <li>
            <span>연봉</span>
            <b>{man(profile.salary)}</b>
          </li>
          <li>
            <span>월급</span>
            <b>{man(profile.monthlyPay)}</b>
          </li>
          <li>
            <span>매달 모을 금액</span>
            <b>{man(profile.monthlySaving)}</b>
          </li>
        </ul>
        <button className="btn btn-quiet btn-wide" onClick={() => setEditing(true)}>
          내 정보와 투자 방식 고치기
        </button>
      </section>

      <section className="block">
        <h2>백업</h2>
        <p className="note">
          기록은 이 폰에만 있어요. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 저장해 두세요.
        </p>
        <button className="btn btn-quiet btn-wide" onClick={() => exportBackup(state, today)}>
          백업 파일 저장하기
        </button>
        <button className="btn btn-quiet btn-wide" onClick={() => fileInput.current?.click()}>
          백업 파일 불러오기
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) importBackup(file)
            e.target.value = ''
          }}
        />
        {notice && (
          <p className="note" role="status">
            {notice}
          </p>
        )}
      </section>

      <section className="block">
        <h2>처음부터 다시</h2>
        <p className="note">
          지금까지 적은 내용을 모두 지우고 첫 질문부터 다시 시작해요. 지운 내용은 되돌릴 수 없으니, 남겨 두려면 먼저
          백업 파일을 저장하세요.
        </p>
        <button
          className="btn btn-quiet btn-wide"
          onClick={() => {
            if (confirm('지금까지 적은 내용을 모두 지우고 처음부터 다시 시작할까요?')) {
              update((s) => Object.assign(s, emptyState()))
            }
          }}
        >
          모두 지우고 다시 시작하기
        </button>
      </section>

      <p className="fine">
        세금 계산은 2027년에 적용되는 세법을 기준으로 한 추정이에요. 실제 연말정산 결과는 다른 공제와 소득에 따라
        달라질 수 있어요.
      </p>

      {editing && (
        <ProfileSheet
          profile={profile}
          today={today}
          onClose={() => setEditing(false)}
          onSave={(next) => {
            update((s) => {
              s.profile = next
            })
            setEditing(false)
          }}
        />
      )}
    </main>
  )
}

function ProfileSheet({
  profile,
  today,
  onSave,
  onClose,
}: {
  profile: Profile
  today: string
  onSave: (profile: Profile) => void
  onClose: () => void
}) {
  const [birthYear, setBirthYear] = useState<number | null>(profile.birthYear ?? null)
  const [salary, setSalary] = useState<number | null>(profile.salary / MAN)
  const [pay, setPay] = useState<number | null>(profile.monthlyPay / MAN)
  const [saving, setSaving] = useState<number | null>(profile.monthlySaving / MAN)
  const [risk, setRisk] = useState<Risk>(profile.risk)
  const [mode, setMode] = useState<Mode>(profile.mode)

  const valid = isBirthYear(birthYear, today) && !!salary && !!pay && !!saving && saving <= pay

  return (
    <Sheet title="내 정보와 투자 방식" onClose={onClose}>
      <NumberField label="태어난 해" unit="년" plain value={birthYear} onChange={setBirthYear} />
      <NumberField label="연봉 (세금 떼기 전)" unit="만원" value={salary} onChange={setSalary} />
      <NumberField label="월급 (세금 뗀 뒤)" unit="만원" value={pay} onChange={setPay} />
      <NumberField
        label="매달 모을 금액"
        unit="만원"
        value={saving}
        onChange={setSaving}
        hint={saving && pay && saving > pay ? '월급보다 많이 모을 수는 없어요' : undefined}
      />
      <h3>투자한 돈이 줄어들면 어떨 것 같나요?</h3>
      <Choices label="투자 성향" value={risk} options={RISK_OPTIONS} onChange={setRisk} />
      <h3>투자 상품은 어떻게 고를까요?</h3>
      <Choices label="투자 방식" value={mode} options={MODE_OPTIONS} onChange={setMode} />
      <button
        className="btn btn-wide"
        disabled={!valid}
        onClick={() =>
          onSave({
            salary: salary! * MAN,
            monthlyPay: pay! * MAN,
            monthlySaving: saving! * MAN,
            risk,
            mode,
            birthYear: birthYear!,
          })
        }
      >
        저장
      </button>
    </Sheet>
  )
}
