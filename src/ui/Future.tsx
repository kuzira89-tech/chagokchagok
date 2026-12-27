import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ViewProps } from '../App'
import { GOAL_AGE, RATE, forecast, isBirthYear, type Forecast } from '../lib/forecast'
import { man, rough } from '../lib/format'
import { NumberField } from './fields'

interface Series {
  id: 'high' | 'mid' | 'low'
  rate: number
  data: Forecast
}

/** 어림한 금액 */
const about = (amount: number) => (amount ? `약 ${rough(amount)}` : '0원')

const percent = (rate: number) => `${rate < 0 ? '−' : ''}${Math.abs(rate)}%`

/** 눈금과 표에 쓰는 짧은 금액: 2.5억, 3,600만. 표에서는 자릿수를 맞춰 2.50억으로 쓴다. */
function short(amount: number, aligned = false): string {
  if (amount >= 100_000_000) {
    const eok = (amount / 100_000_000).toFixed(2)
    return `${aligned ? eok : Number(eok)}억`
  }
  return amount < 5_000 ? '0' : `${Math.round(amount / 10_000).toLocaleString('ko-KR')}만`
}

/** 만 60세까지 지금처럼 모으면 어떻게 되는지 보여 준다. 약속이 아니라 가정으로 계산한 모습이다. */
export function Future({ state, prices, today, update }: ViewProps) {
  const profile = state.profile!
  const rate = state.rate
  const [chosen, setChosen] = useState<number | null>(null)

  if (!profile.birthYear) {
    return (
      <BirthYearForm
        today={today}
        onSave={(year) =>
          update((s) => {
            s.profile!.birthYear = year
          })
        }
      />
    )
  }

  const mid = forecast(state, prices, today, rate)
  if (!mid) {
    return (
      <main>
        <section className="bonus">
          <h1>미래</h1>
          <p>
            만 {GOAL_AGE}세가 되는 {profile.birthYear + GOAL_AGE}년까지 모으는 모습을 보여 주는 화면이에요. 그때가 되어서
            더 보여 드릴 것이 없어요.
          </p>
          <p>태어난 해는 플랜 탭의 내 정보에서 고칠 수 있어요.</p>
        </section>
      </main>
    )
  }

  const series: Series[] = [
    { id: 'high', rate: rate + 1, data: forecast(state, prices, today, rate + 1)! },
    { id: 'mid', rate, data: mid },
    { id: 'low', rate: rate - 1, data: forecast(state, prices, today, rate - 1)! },
  ]
  const rising = [...series].reverse()
  const { points } = mid
  const picked = Math.min(chosen ?? points.length - 1, points.length - 1)
  const at = points[picked]
  const when = at.month === 0 ? '지금' : `${at.year}년 12월 (만 ${at.age}세)`
  const setRate = (next: number) =>
    update((s) => {
      s.rate = next
    })

  return (
    <main>
      <section className="bonus">
        <h1>
          매달 {man(profile.monthlySaving)}씩 모으면
          <br />만 {GOAL_AGE}세가 되는 {mid.endYear}년에는
        </h1>
        <p className="bonus-num future-num">{about(mid.total)}</p>
        <dl className="pairs">
          <div>
            <dt>넣는 돈</dt>
            <dd>{man(mid.now + mid.toPay)}</dd>
          </div>
          <div>
            <dt>불어나는 돈</dt>
            <dd className={mid.growth < 0 ? 'down' : mid.growth > 0 ? 'up' : undefined}>{about(mid.growth)}</dd>
          </div>
        </dl>
        <p className="fine">
          투자한 돈이 해마다 {percent(rate)}씩 불어난다고 가정한 금액이에요. 약속된 금액이 아니에요.
        </p>
      </section>

      <section className="block">
        <h2>
          해마다 모이는 돈<span>가정으로 그린 모습</span>
        </h2>
        <h3>투자한 돈이 한 해에 몇 %씩 불어난다고 볼까요?</h3>
        <div className="stepper" role="group" aria-label="한 해에 불어나는 비율">
          <button
            type="button"
            className="btn btn-quiet"
            aria-label="1% 낮추기"
            disabled={rate <= RATE.min}
            onClick={() => setRate(rate - 1)}
          >
            −
          </button>
          <output>연 {percent(rate)}</output>
          <button
            type="button"
            className="btn btn-quiet"
            aria-label="1% 올리기"
            disabled={rate >= RATE.max}
            onClick={() => setRate(rate + 1)}
          >
            +
          </button>
        </div>
        <p className="note">
          앞으로 얼마나 불어날지는 아무도 몰라요. 그래서 연 {percent(rate - 1)}일 때와 연 {percent(rate + 1)}일 때도 함께
          그렸어요.
        </p>

        <Chart
          series={series}
          picked={picked}
          onPick={setChosen}
          valueText={`${when}, 연 ${percent(rate)}라면 ${about(at.total)}`}
        />
        <h3>{when}</h3>
        <ul className="legend">
          {series.map((s) => (
            <li key={s.id} className={`s-${s.id}`}>
              <i className="key" />
              <span>연 {percent(s.rate)}라면</span>
              <b>{about(s.data.points[picked].total)}</b>
            </li>
          ))}
          <li className="s-paid">
            <i className="key" />
            <span>넣는 돈</span>
            <b>{man(at.paid)}</b>
          </li>
        </ul>
        <p className="fine">그래프를 누르면 그 해의 금액을 볼 수 있어요.</p>

        <details className="yearly">
          <summary>해마다 표로 보기</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">만 나이</th>
                <th scope="col">넣는 돈</th>
                {rising.map((s) => (
                  <th key={s.id} scope="col">
                    연 {percent(s.rate)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.month}>
                  <th scope="row">{p.month === 0 ? '지금' : `${p.age}세`}</th>
                  <td>{short(p.paid, true)}</td>
                  {rising.map((s) => (
                    <td key={s.id}>{short(s.data.points[i].total, true)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fine">해마다 12월의 금액이에요.</p>
        </details>
      </section>

      <section className="block">
        <h2>
          아끼는 세금<span>모두 {about(mid.credit + mid.isaSaved)}</span>
        </h2>
        <ul className="lines">
          <li>
            <span>
              연금저축·IRP 세액공제
              <small>연말정산에서 돌려받는 돈을 {mid.endYear}년까지 더했어요</small>
            </span>
            <b>{about(mid.credit)}</b>
          </li>
          <li>
            <span>
              ISA에서 덜 내는 세금
              <small>불어난 돈에 붙는 세금이 일반 계좌보다 적어요</small>
            </span>
            <b>{about(mid.isaSaved)}</b>
          </li>
        </ul>
        <p className="note">
          돌려받는 세금은 위의 모이는 돈에 넣지 않았어요. ISA는 지금 계좌를 {mid.endYear}년까지 이어 가다가 그때 찾는다고
          보고 계산했어요.
        </p>
      </section>

      <section className="block">
        <h2>이렇게 계산했어요</h2>
        <p className="note">
          매달 모을 금액과 연봉, 세법이 {mid.endYear}년까지 지금과 같고, 다음 달부터 플랜대로 빠짐없이 넣는다고 봤어요.
        </p>
        <p className="note">
          투자하는 계좌(연금저축, IRP, ISA, 주식 계좌)의 돈만 해마다 같은 비율로 불어난다고 봤어요. 실제로는 해마다
          오르내리고, 넣은 돈보다 줄어들 수도 있어요.
        </p>
        <p className="note">
          비상금 통장과 목돈 통장의 이자, 물가가 오르는 것, 나중에 내는 세금은 넣지 않았어요. 연금저축과 IRP의 돈은
          연금으로 받을 때 세금(3.3~5.5%)을 내고, 주식 계좌에서 불어난 돈에도 세금이 붙을 수 있어요.
        </p>
        {mid.now > 0 && <p className="note">넣는 돈은 지금 모은 돈에 앞으로 넣을 돈을 더한 금액이에요.</p>}
      </section>
    </main>
  )
}

function BirthYearForm({ today, onSave }: { today: string; onSave: (year: number) => void }) {
  const [year, setYear] = useState<number | null>(null)
  return (
    <main>
      <form
        className="bonus"
        onSubmit={(e) => {
          e.preventDefault()
          if (isBirthYear(year, today)) onSave(year)
        }}
      >
        <h1>미래</h1>
        <p>태어난 해를 알려 주면 만 {GOAL_AGE}세까지 모았을 때의 모습을 보여 드려요.</p>
        <NumberField label="태어난 해" unit="년" plain value={year} onChange={setYear} hint="예: 1990" />
        <button type="submit" className="btn btn-wide" disabled={!isBirthYear(year, today)}>
          저장
        </button>
      </form>
    </main>
  )
}

const HEIGHT = 240
const TOP = 18
const FLOOR = HEIGHT - 28

/** 눈금 간격: 다섯 칸을 넘지 않는 1, 2, 2.5, 5 단위 */
function tickStep(max: number): number {
  const raw = max / 5
  const unit = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find((m) => m * unit >= raw)! * unit
}

interface ChartProps {
  /** 높은 비율부터 */
  series: Series[]
  picked: number
  onPick: (index: number) => void
  valueText: string
}

/** 넣는 돈(회색)과 비율별로 모이는 돈(선). 누르거나 좌우 화살표로 해를 고른다. */
function Chart({ series, picked, onPick, valueText }: ChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { points, months } = series[0].data
  const last = points.length - 1
  // 고른 비율의 선이 맨 위에 오도록 마지막에 그린다
  const drawn = [series[2], series[0], series[1]]
  // 세로 눈금은 가장 높은 선이 들어가는 가장 가까운 눈금까지
  const step = tickStep(series[0].data.total)
  const top = Math.ceil(series[0].data.total / step) * step
  const ticks = Array.from({ length: Math.round(top / step) }, (_, i) => (i + 1) * step)

  const x = (month: number) => (month / months) * width
  const y = (value: number) => FLOOR - (value / top) * (FLOOR - TOP)
  const trace = (values: number[]) => values.map((v, i) => `${x(points[i].month)},${y(v)}`).join(' ')
  const paid = trace(points.map((p) => p.paid))
  // 나이 눈금은 5살마다, 자리가 좁으면 10살마다. "지금"과 겹치는 것은 뺀다
  const every = (60 / months) * width >= 56 ? 5 : 10
  const ages = points.filter((p, i) => i > 0 && p.age % every === 0 && (i === last || x(p.month) >= 52))

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const month = ((e.clientX - rect.left) / rect.width) * months
    let best = 0
    points.forEach((p, i) => {
      if (Math.abs(p.month - month) < Math.abs(points[best].month - month)) best = i
    })
    onPick(best)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const moves: Record<string, number | undefined> = {
      ArrowLeft: picked - 1,
      ArrowDown: picked - 1,
      ArrowRight: picked + 1,
      ArrowUp: picked + 1,
      Home: 0,
      End: last,
    }
    const next = moves[e.key]
    if (next === undefined) return
    e.preventDefault()
    onPick(Math.max(0, Math.min(last, next)))
  }

  const at = x(points[picked].month)
  return (
    <div
      ref={box}
      className="chart"
      role="slider"
      tabIndex={0}
      aria-label="금액을 볼 해"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={picked}
      aria-valuetext={valueText}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
          {ticks.map((v) => (
            <line key={v} className="chart-grid" x1={0} x2={width} y1={y(v)} y2={y(v)} />
          ))}
          <polygon className="chart-area s-paid" points={`0,${FLOOR} ${paid} ${width},${FLOOR}`} />
          <polyline className="chart-line s-paid" points={paid} />
          {drawn.map((s) => (
            <polyline key={s.id} className={`chart-line s-${s.id}`} points={trace(s.data.points.map((p) => p.total))} />
          ))}
          <line className="chart-base" x1={0} x2={width} y1={FLOOR} y2={FLOOR} />
          {ticks.map((v) => (
            <text key={v} className="chart-y" x={0} y={y(v) - 5}>
              {short(v)}
            </text>
          ))}
          <text x={0} y={HEIGHT - 8}>
            지금
          </text>
          {ages.map((p) => (
            <text key={p.month} x={x(p.month)} y={HEIGHT - 8} textAnchor={p.month === months ? 'end' : 'middle'}>
              {p.age}세
            </text>
          ))}
          <line className="chart-cross" x1={at} x2={at} y1={TOP - 8} y2={FLOOR} />
          <circle className="chart-dot s-paid" cx={at} cy={y(points[picked].paid)} r={5} />
          {drawn.map((s) => (
            <circle key={s.id} className={`chart-dot s-${s.id}`} cx={at} cy={y(s.data.points[picked].total)} r={5} />
          ))}
        </svg>
      )}
    </div>
  )
}
