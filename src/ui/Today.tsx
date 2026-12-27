import { useState } from 'react'
import { ACCOUNT_NAMES, type Account, type AccountKind, type AppState } from '../lib/types'
import type { ViewProps } from '../App'
import type { Plan } from '../lib/plan'
import { TAX, creditRate, maturityAlert } from '../lib/tax'
import { XP_PER_LEVEL, buildTasks, isMonthly, levelOf, streak, type Task } from '../lib/quests'
import { completeAuto, completeBuy, completeDeposit, completeOpen, nextStage, planOf } from '../lib/store'
import { buyList } from '../lib/presets'
import { principal, summarize } from '../lib/summary'
import { man, signedMan, won } from '../lib/format'
import { AccountSheet } from './AccountSheet'
import { NumberField } from './fields'
import { Gauge } from './Gauge'
import { PlanLines } from './options'
import { Sheet } from './Sheet'
import { Stamp } from './Stamp'

const MAN = 10_000

const OPEN_HINT: Record<AccountKind, string> = {
  emergency: '은행 앱에서 언제든 넣고 뺄 수 있는 통장으로 만들어요',
  pension: '증권사 앱에서 "연금저축" 계좌를 만들어요',
  irp: '증권사 앱에서 "IRP" 계좌를 만들어요',
  isa: '증권사 앱에서 "중개형 ISA"를 만들어요. 만기는 3년 이상으로 직접 정하고, 3년이 지나야 세금 혜택을 받아요',
  lump: '은행 앱에서 예금이나 적금 통장을 만들어요',
  stock: '증권사 앱에서 주식 계좌를 만들어요',
}

const AUTO_HINT: Record<Plan['stage'], string> = {
  1: '한 번 걸어 두면 매달 저절로 들어가요',
  2: '비상금을 다 모았으니 금액을 새로 맞춰요',
  3: 'ISA에 더 넣을 자리가 없으니 금액을 새로 맞춰요',
}

/** ISA 만기일을 적어 달라는 말, 또는 만기가 다가왔거나 됐다는 말 */
function maturityNote(isa: Account, today: string): string {
  if (!isa.maturity) {
    return isa.opened ? 'ISA 만기일을 통장 탭의 ISA에 적어 두면, 연장할 때가 되면 알려 드려요.' : ''
  }
  switch (maturityAlert(isa.maturity, today)) {
    case 'soon':
      return `ISA 만기일(${isa.maturity})이 다가와요. 연장하려면 만기 하루 전까지 가입한 증권사에 신청해야 하고, 만기가 지나면 연장할 수 없어요.`
    case 'due':
      return `ISA 만기일(${isa.maturity})이 됐어요. 연장했다면 통장 탭의 ISA에서 새 만기일로 고쳐 주세요. 해지하고 새로 만들었다면 같은 곳에서 "새 ISA로 다시 시작하기"를 눌러요.`
    default:
      return ''
  }
}

function depositHint(kind: AccountKind, state: AppState, plan: Plan): string {
  switch (kind) {
    case 'emergency': {
      const left = plan.emergencyTarget - state.accounts.emergency.cash
      return left > 0
        ? `목표 ${man(plan.emergencyTarget)}까지 ${man(left)} 남았어요`
        : '목표를 채웠어요. 다음 달부터 플랜이 바뀌어요'
    }
    case 'pension':
    case 'irp':
      return `넣은 돈의 ${(creditRate(state.profile!.salary) * 100).toFixed(1)}%를 연말정산에서 돌려받아요`
    case 'isa':
      return '여기서 불어난 돈은 세금을 덜 내요'
    case 'lump':
      return '몇 년 안에 쓸 큰돈을 따로 모아요'
    case 'stock':
      return '한도 없이 자유롭게 투자해요'
  }
}

function describe(task: Task, state: AppState, plan: Plan) {
  const name = task.kind ? ACCOUNT_NAMES[task.kind] : ''
  switch (task.type) {
    case 'open':
      return { title: `${name} 만들기`, hint: OPEN_HINT[task.kind!], action: '만들었어요', stamp: '개설' }
    case 'auto':
      return {
        title: '월급날 자동이체 걸기',
        // ISA를 건너뛰던 금액으로 걸어 뒀다가 ISA가 플랜에 돌아온 달
        hint:
          plan.stage === 2 && state.autoStage === 3
            ? 'ISA에 다시 넣을 수 있으니 금액을 새로 맞춰요'
            : AUTO_HINT[plan.stage],
        action: '금액 보기',
        stamp: '이체',
      }
    case 'deposit':
      return {
        title: `${name}에 ${man(task.amount)} 넣기`,
        hint: depositHint(task.kind!, state, plan),
        action: '넣었어요',
        stamp: '입금',
      }
    case 'buy': {
      const list = buyList(task.kind!, state.profile!, task.amount)
      return {
        title: `${name}에서 상품 사기`,
        hint: list.map((item) => `${item.product.role} ${man(item.amount)}`).join(', '),
        action: '샀어요',
        stamp: '매수',
      }
    }
  }
}

export function Today(view: ViewProps) {
  const { state, prices, today, update } = view
  const month = today.slice(0, 7)
  const plan = planOf(state)
  const tasks = buildTasks(state, plan, month)
  const once = tasks.filter((t) => !isMonthly(t))
  const monthly = tasks.filter(isMonthly)
  const summary = summarize(state, prices, today.slice(0, 4))
  const run = streak(state.fullMonths, month)
  const isaNote = maturityNote(state.accounts.isa, today)
  const stampDate = `${month.slice(2, 4)}.${month.slice(5)}`

  const [open, setOpen] = useState<Task | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)

  const finish = (task: Task, mutate: (draft: AppState) => void) => {
    update(mutate)
    setFresh(task.id)
    setOpen(null)
  }
  const start = (task: Task) => {
    if (task.type === 'open') finish(task, (s) => completeOpen(s, month, task.kind!))
    else setOpen(task)
  }

  const rows = (list: Task[]) => (
    <ul className="rows">
      {list.map((task) => {
        const text = describe(task, state, plan)
        return (
          <li key={task.id} className="row">
            <div className="row-text">
              <strong>{text.title}</strong>
              <span>{text.hint}</span>
            </div>
            {task.done ? (
              <Stamp id={task.id} top={text.stamp} date={stampDate} fresh={fresh === task.id} />
            ) : (
              <button className="btn" onClick={() => start(task)}>
                {text.action}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )

  return (
    <main>
      <header className="top">
        <h1>차곡차곡</h1>
        <div className="level">
          <strong>레벨 {levelOf(state.xp)}</strong>
          <div
            className="xp"
            role="progressbar"
            aria-label="다음 레벨까지"
            aria-valuemin={0}
            aria-valuemax={XP_PER_LEVEL}
            aria-valuenow={state.xp % XP_PER_LEVEL}
          >
            <i style={{ width: `${state.xp % XP_PER_LEVEL}%` }} />
          </div>
        </div>
      </header>

      <section className="bonus">
        <h2>덤으로 생긴 돈</h2>
        <p className={summary.bonus < 0 ? 'bonus-num down' : summary.bonus > 0 ? 'bonus-num up' : 'bonus-num'}>
          {signedMan(summary.bonus)}
        </p>
        <dl className="pairs">
          <div>
            <dt>돌려받는 세금</dt>
            <dd>{man(summary.creditAllYears)}</dd>
          </div>
          <div>
            <dt>투자로 불어난 돈</dt>
            <dd className={summary.profit < 0 ? 'down' : summary.profit > 0 ? 'up' : undefined}>
              {signedMan(summary.profit)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="block">
        <h2>
          {Number(month.slice(5))}월 할 일
          <span>
            도장 {tasks.filter((t) => t.done).length}/{tasks.length}
          </span>
        </h2>
        {run > 0 && <p className="note">{run}개월 연속으로 다 채웠어요.</p>}
        {isaNote && <p className="note">{isaNote}</p>}
        {once.length > 0 && (
          <>
            <h3>처음 한 번만</h3>
            {rows(once)}
            <h3>매달</h3>
          </>
        )}
        {rows(monthly)}
        {monthly.length > 0 && monthly.every((t) => t.done) && (
          <p className="note">이번 달 할 일을 다 했어요. 다음 달에 만나요.</p>
        )}
      </section>

      <section className="block">
        <h2>올해 채운 만큼</h2>
        {plan.stage === 1 && (
          <Gauge
            title="비상금"
            value={state.accounts.emergency.cash}
            max={plan.emergencyTarget}
            caption="다 모으면 ISA와 주식 계좌로 넘어가요"
          />
        )}
        <Gauge
          title="연금 세액공제"
          value={summary.creditBase}
          max={TAX.pensionIrpLimit}
          caption={
            summary.creditBase > 0
              ? `연말정산에서 ${won(summary.creditThisYear)}을 돌려받아요`
              : `넣은 돈의 ${(creditRate(state.profile!.salary) * 100).toFixed(1)}%를 연말정산에서 돌려받아요`
          }
        />
        {plan.stage === 3 ? (
          <Gauge
            title="ISA 총 한도"
            value={principal(state.accounts.isa)}
            max={TAX.isaTotalLimit}
            caption={
              nextStage(state) === 2
                ? '다시 넣을 자리가 생겼어요. 다음 달부터 플랜에 들어가요'
                : `한 계좌에 ${man(TAX.isaTotalLimit)}까지만 넣을 수 있어서 플랜에서 뺐어요`
            }
          />
        ) : (
          <Gauge
            title="ISA 한도"
            value={summary.isaPaidThisYear}
            max={TAX.isaYearLimit}
            caption={
              summary.isaSaved > 0
                ? `수익에 붙을 세금 ${man(summary.isaSaved)}을 아꼈어요 (추정)`
                : '여기서 불어난 돈은 세금을 덜 내요'
            }
          />
        )}
      </section>

      {open?.type === 'auto' && (
        <Sheet title="월급날 자동이체 걸기" onClose={() => setOpen(null)}>
          <p>은행 앱에서 월급 통장의 돈이 아래 통장으로 매달 나가도록 걸어요.</p>
          {plan.stage === 3 && (
            <p>
              ISA는 한 계좌에 {man(TAX.isaTotalLimit)}까지만 넣을 수 있어요. ISA로 가던 돈은 주식 계좌와 목돈 통장으로
              돌렸으니, ISA로 나가던 자동이체는 꺼 주세요.
            </p>
          )}
          <PlanLines plan={plan} />
          <button className="btn btn-wide" onClick={() => finish(open, (s) => completeAuto(s, month))}>
            걸어 뒀어요, 도장 찍기
          </button>
        </Sheet>
      )}
      {open?.type === 'deposit' && (
        <DepositSheet
          task={open}
          onClose={() => setOpen(null)}
          onDone={(amount) => finish(open, (s) => completeDeposit(s, month, today, open.kind!, amount))}
        />
      )}
      {open?.type === 'buy' && (
        <AccountSheet
          {...view}
          kind={open.kind!}
          buyAmount={open.amount}
          onClose={() => setOpen(null)}
          onSave={(holdings, cash) => finish(open, (s) => completeBuy(s, month, open.kind!, holdings, cash))}
        />
      )}
    </main>
  )
}

function DepositSheet({ task, onDone, onClose }: { task: Task; onDone: (amount: number) => void; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(task.amount / MAN)
  return (
    <Sheet title={`${ACCOUNT_NAMES[task.kind!]}에 넣기`} onClose={onClose}>
      <NumberField label="넣은 금액" unit="만원" value={amount} onChange={setAmount} />
      <button className="btn btn-wide" disabled={!amount} onClick={() => onDone(amount! * MAN)}>
        넣었어요, 도장 찍기
      </button>
    </Sheet>
  )
}
