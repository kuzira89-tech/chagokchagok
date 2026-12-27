import { describe, expect, it } from 'vitest'
import type { Prices, Profile } from './types'
import { isaSaving, maturityAlert, pensionCredit } from './tax'
import { buildPlan, stageFor } from './plan'
import { BOND_ETF, STOCK_ETF, TDF, buyList, buyShares, mixFor } from './presets'
import { buildTasks, levelOf, prevMonth, streak } from './quests'
import {
  completeAuto,
  completeBuy,
  completeDeposit,
  completeOpen,
  emptyState,
  finishOnboarding,
  nextStage,
  parseState,
  planOf,
  restartIsa,
  rollMonth,
} from './store'
import { principal, summarize } from './summary'
import { man, signedMan, won } from './format'

const MAN = 10_000

// 연봉 1.2억, 월 실수령 750만원, 매달 300만원 저축
const sample: Profile = {
  salary: 12_000 * MAN,
  monthlyPay: 750 * MAN,
  monthlySaving: 300 * MAN,
  risk: 'balanced',
  mode: 'ratio',
}

describe('연금 세액공제', () => {
  it('총급여 5,500만원 초과는 13.2%', () => {
    expect(pensionCredit(12_000 * MAN, 600 * MAN, 300 * MAN)).toEqual({ base: 900 * MAN, credit: 1_188_000 })
  })
  it('총급여 5,500만원 이하는 16.5%', () => {
    expect(pensionCredit(5_500 * MAN, 600 * MAN, 300 * MAN).credit).toBe(1_485_000)
    expect(pensionCredit(5_500 * MAN + 1, 600 * MAN, 300 * MAN).credit).toBe(1_188_000)
  })
  it('연금저축만으로는 600만원까지만 공제된다', () => {
    expect(pensionCredit(12_000 * MAN, 900 * MAN, 0).base).toBe(600 * MAN)
  })
  it('IRP만으로는 900만원까지 공제된다', () => {
    expect(pensionCredit(12_000 * MAN, 0, 1_200 * MAN).base).toBe(900 * MAN)
  })
  it('합쳐서 900만원을 넘지 않는다', () => {
    expect(pensionCredit(12_000 * MAN, 600 * MAN, 500 * MAN).base).toBe(900 * MAN)
  })
})

describe('ISA 절세 추정', () => {
  it('수익이 없으면 0', () => {
    expect(isaSaving(12_000 * MAN, 0)).toBe(0)
    expect(isaSaving(12_000 * MAN, -50 * MAN)).toBe(0)
  })
  it('비과세 한도 안의 수익은 15.4%를 전부 아낀다', () => {
    expect(isaSaving(12_000 * MAN, 100 * MAN)).toBe(154_000)
  })
  it('한도를 넘는 수익에는 9.9%를 낸다', () => {
    // 500만 × 15.4% − (500만 − 200만) × 9.9%
    expect(isaSaving(12_000 * MAN, 500 * MAN)).toBe(473_000)
  })
  it('총급여 5,000만원 이하는 비과세 한도가 400만원', () => {
    expect(isaSaving(4_000 * MAN, 500 * MAN)).toBe(671_000)
  })
})

describe('플랜', () => {
  const sum = (lines: Record<string, number>) => Object.values(lines).reduce((a, b) => a + b, 0)

  it('1단계: 연금 한도를 채우고 나머지는 비상금', () => {
    const plan = buildPlan(sample, 1)
    expect(plan.lines).toEqual({ emergency: 225 * MAN, pension: 50 * MAN, irp: 25 * MAN, isa: 0, lump: 0, stock: 0 })
    expect(plan.emergencyTarget).toBe(1_350 * MAN)
  })
  it('2단계: 연금, ISA를 채우고 남는 돈을 성향 비율로 나눈다', () => {
    expect(buildPlan(sample, 2).lines).toEqual({
      emergency: 0,
      pension: 50 * MAN,
      irp: 25 * MAN,
      isa: 166 * MAN,
      stock: 29 * MAN,
      lump: 30 * MAN,
    })
    expect(buildPlan({ ...sample, risk: 'growth' }, 2).lines.stock).toBe(41 * MAN)
  })
  it('3단계: ISA를 건너뛰고 남는 돈을 성향 비율로 나눈다', () => {
    expect(buildPlan(sample, 3).lines).toEqual({
      emergency: 0,
      pension: 50 * MAN,
      irp: 25 * MAN,
      isa: 0,
      stock: 112 * MAN,
      lump: 113 * MAN,
    })
  })
  it('1단계에서는 모을 금액의 절반 이상이 비상금으로 간다', () => {
    expect(buildPlan({ ...sample, monthlySaving: 100 * MAN }, 1).lines).toMatchObject({
      pension: 50 * MAN,
      irp: 0,
      emergency: 50 * MAN,
    })
    expect(buildPlan({ ...sample, monthlySaving: 30 * MAN }, 1).lines).toMatchObject({
      pension: 15 * MAN,
      emergency: 15 * MAN,
    })
  })
  it('나눈 금액의 합은 항상 모을 금액과 같다', () => {
    for (const saving of [0, 7, 30, 75, 100, 241, 242, 300, 500, 1_000]) {
      for (const stage of [1, 2, 3] as const) {
        const plan = buildPlan({ ...sample, monthlySaving: saving * MAN }, stage)
        expect(sum(plan.lines)).toBe(saving * MAN)
      }
    }
  })
  it('비상금이 목표에 닿으면 2단계', () => {
    expect(stageFor(sample, 1_350 * MAN - 1)).toBe(1)
    expect(stageFor(sample, 1_350 * MAN)).toBe(2)
  })
  it('ISA에 한 달 치가 더 들어갈 자리가 없으면 3단계', () => {
    // 한 계좌에 1억원까지, 한 달 치는 166만원
    expect(stageFor(sample, 1_350 * MAN, 9_834 * MAN)).toBe(2)
    expect(stageFor(sample, 1_350 * MAN, 9_835 * MAN)).toBe(3)
    // 비상금이 모자라면 ISA와 상관없이 1단계
    expect(stageFor(sample, 0, 10_000 * MAN)).toBe(1)
  })
})

describe('ISA 만기 안내', () => {
  it('만기 3개월 전부터 알리고, 만기일부터는 만기가 됐다고 알린다', () => {
    expect(maturityAlert('2030-01-15', '2029-10-14')).toBe(null)
    expect(maturityAlert('2030-01-15', '2029-10-15')).toBe('soon')
    expect(maturityAlert('2030-01-15', '2030-01-14')).toBe('soon')
    expect(maturityAlert('2030-01-15', '2030-01-15')).toBe('due')
    expect(maturityAlert('2030-01-15', '2031-03-02')).toBe('due')
  })
  it('석 달 전에 같은 날짜가 없으면 그 달의 마지막 날부터 알린다', () => {
    // 5월 31일의 석 달 전은 2월의 마지막 날 (2032년은 윤년)
    expect(maturityAlert('2032-05-31', '2032-02-28')).toBe(null)
    expect(maturityAlert('2032-05-31', '2032-02-29')).toBe('soon')
    expect(maturityAlert('2031-05-31', '2031-02-27')).toBe(null)
    expect(maturityAlert('2031-05-31', '2031-02-28')).toBe('soon')
    expect(maturityAlert('2031-05-29', '2031-02-28')).toBe('soon')
    expect(maturityAlert('2030-07-31', '2030-04-29')).toBe(null)
    expect(maturityAlert('2030-07-31', '2030-04-30')).toBe('soon')
    expect(maturityAlert('2030-12-31', '2030-09-30')).toBe('soon')
    // 석 달 전이 지난해인 경우
    expect(maturityAlert('2030-02-28', '2029-11-27')).toBe(null)
    expect(maturityAlert('2030-02-28', '2029-11-28')).toBe('soon')
  })
  it('만기일을 적지 않았으면 알리지 않는다', () => {
    expect(maturityAlert(undefined, '2030-01-15')).toBe(null)
  })
})

describe('담을 상품', () => {
  it('비율 모드는 성향 비율대로 주식 ETF와 채권 ETF로 나눈다', () => {
    expect(mixFor('isa', { ...sample, risk: 'stable' })).toEqual([
      { product: STOCK_ETF, ratio: 0.3 },
      { product: BOND_ETF, ratio: 0.7 },
    ])
    expect(mixFor('irp', { ...sample, risk: 'growth' })[0].ratio).toBe(0.7)
  })
  it('살 금액은 만원 단위로 나누고 합은 넣은 돈과 같다', () => {
    const list = buyList('pension', { ...sample, risk: 'stable' }, 25 * MAN)
    expect(list.map((item) => item.amount)).toEqual([7 * MAN, 18 * MAN])
  })
  it('간단 모드는 TDF 하나에 모두 넣는다', () => {
    expect(buyList('isa', { ...sample, mode: 'simple' }, 166 * MAN)).toEqual([{ product: TDF, amount: 166 * MAN }])
  })

  const closes: Prices = {
    asOf: '2026-12-23',
    items: {
      [STOCK_ETF.code]: { name: STOCK_ETF.name, price: 24_520 },
      [BOND_ETF.code]: { name: BOND_ETF.name, price: 8_460 },
      [TDF.code]: { name: TDF.name, price: 11_210 },
    },
  }
  it('남은 현금을 비율대로 나눠 상품마다 몇 주 살 수 있는지 구한다', () => {
    // 적극형은 50만원을 35만원과 15만원으로 나눈다
    expect(buyShares('pension', { ...sample, risk: 'growth' }, 50 * MAN, closes)).toEqual([
      { product: STOCK_ETF, qty: 14, cost: 14 * 24_520 },
      { product: BOND_ETF, qty: 17, cost: 17 * 8_460 },
    ])
    // 간단 모드는 현금 전부로 TDF를 산다
    expect(buyShares('pension', { ...sample, mode: 'simple' }, 50 * MAN, closes)).toEqual([
      { product: TDF, qty: 44, cost: 44 * 11_210 },
    ])
  })
  it('살 수량의 값을 모두 더해도 남은 현금을 넘지 않는다', () => {
    // 1주 값의 배수로 딱 떨어지는 현금: 24,520원 × 3주 + 8,460원 × 9주
    const cash = 3 * 24_520 + 9 * 8_460
    for (const risk of ['stable', 'balanced', 'growth'] as const) {
      const shares = buyShares('isa', { ...sample, risk }, cash, closes)
      expect(shares.reduce((sum, item) => sum + item.cost, 0)).toBeLessThanOrEqual(cash)
    }
  })
  it('시세를 모르거나 1주 값이 안 되면 0주다', () => {
    expect(buyShares('pension', sample, 50 * MAN, null).map((item) => item.qty)).toEqual([0, 0])
    expect(buyShares('pension', sample, 1 * MAN, closes)).toEqual([
      { product: STOCK_ETF, qty: 0, cost: 0 },
      { product: BOND_ETF, qty: 0, cost: 0 },
    ])
  })
})

describe('할 일과 도장', () => {
  const start = () => {
    const state = emptyState()
    finishOnboarding(state, sample, '2027-01')
    return state
  }
  const ids = (state: ReturnType<typeof start>, month: string) =>
    buildTasks(state, planOf(state), month).map((t) => t.id)

  it('첫 달에는 계좌 만들기 6개, 자동이체, 매달 할 일 5개가 나온다', () => {
    const state = start()
    const tasks = buildTasks(state, planOf(state), '2027-01')
    expect(tasks.map((t) => t.id)).toEqual([
      'open:emergency',
      'open:pension',
      'open:irp',
      'open:isa',
      'open:lump',
      'open:stock',
      'auto:1',
      'deposit:emergency',
      'deposit:pension',
      'buy:pension',
      'deposit:irp',
      'buy:irp',
    ])
    expect(tasks.every((t) => !t.done)).toBe(true)
  })

  it('한 번만 하는 일은 끝낸 달에만 도장과 함께 남는다', () => {
    const state = start()
    completeOpen(state, '2027-01', 'pension')
    completeAuto(state, '2027-01')
    expect(state.xp).toBe(50)
    expect(ids(state, '2027-01')).toContain('open:pension')
    expect(ids(state, '2027-02')).not.toContain('open:pension')
    expect(ids(state, '2027-02')).not.toContain('auto:1')
  })

  it('넣은 돈은 잔액과 기록에 반영된다', () => {
    const state = start()
    completeDeposit(state, '2027-01', '2027-01-25', 'emergency', 225 * MAN)
    expect(state.accounts.emergency.cash).toBe(225 * MAN)
    expect(state.accounts.emergency.deposits).toHaveLength(1)
    expect(state.xp).toBe(10)
  })

  it('같은 도장을 두 번 찍어도 경험치는 한 번만 오른다', () => {
    const state = start()
    completeOpen(state, '2027-01', 'isa')
    completeOpen(state, '2027-01', 'isa')
    expect(state.xp).toBe(20)
  })

  const finishMonth = (state: ReturnType<typeof start>, month: string) => {
    for (const task of buildTasks(state, planOf(state), month)) {
      if (task.type === 'deposit') completeDeposit(state, month, `${month}-25`, task.kind!, task.amount)
      if (task.type === 'buy') completeBuy(state, month, task.kind!, [], state.accounts[task.kind!].cash)
    }
  }

  it('매달 할 일을 다 끝내면 연속 기록이 쌓인다', () => {
    const state = start()
    finishMonth(state, '2027-01')
    expect(state.fullMonths).toEqual(['2027-01'])
    rollMonth(state, '2027-02')
    completeDeposit(state, '2027-02', '2027-02-25', 'emergency', 225 * MAN)
    expect(state.fullMonths).toEqual(['2027-01'])
  })

  it('비상금을 다 모으면 다음 달부터 2단계로 바뀐다', () => {
    const state = start()
    for (const month of ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']) {
      rollMonth(state, month)
      finishMonth(state, month)
    }
    expect(state.accounts.emergency.cash).toBe(1_350 * MAN)
    expect(state.stage).toBe(1) // 달이 바뀌기 전까지는 그대로
    rollMonth(state, '2027-07')
    expect(state.stage).toBe(2)
    expect(ids(state, '2027-07')).toContain('deposit:isa')
    expect(ids(state, '2027-07')).not.toContain('deposit:emergency')
    expect(ids(state, '2027-07')).toContain('auto:2')
    expect(streak(state.fullMonths, '2027-07')).toBe(6)
  })

  it('ISA 한도를 채우면 다음 달부터 ISA를 건너뛰고 자동이체를 다시 맞춘다', () => {
    const nextMonth = (month: string) => {
      const [y, m] = month.split('-').map(Number)
      return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
    }
    const state = start()
    completeDeposit(state, '2027-01', '2027-01-25', 'emergency', 1_350 * MAN)
    // 2단계로 60달 동안 ISA에 166만원씩 넣으면 9,960만원
    let month = '2027-01'
    for (let i = 0; i < 60; i++) {
      month = nextMonth(month)
      rollMonth(state, month)
      finishMonth(state, month)
    }
    expect(principal(state.accounts.isa)).toBe(9_960 * MAN)
    expect(state.stage).toBe(2) // 달이 바뀌기 전까지는 그대로
    month = nextMonth(month)
    rollMonth(state, month)
    expect(state.stage).toBe(3)
    expect(ids(state, month)).not.toContain('deposit:isa')
    expect(ids(state, month)).not.toContain('buy:isa')
    expect(ids(state, month)).toContain('auto:3')
  })

  it('ISA를 해지하고 새로 만들면 기록을 비우고, 다음 달부터 ISA가 플랜에 돌아온다', () => {
    const state = start()
    completeDeposit(state, '2027-01', '2027-01-25', 'emergency', 1_350 * MAN)
    completeDeposit(state, '2027-01', '2027-01-25', 'isa', 10_000 * MAN)
    completeBuy(state, '2027-01', 'isa', [{ code: '000001', qty: 100 }], 50 * MAN)
    state.accounts.isa.maturity = '2030-01-25'
    rollMonth(state, '2027-02')
    completeAuto(state, '2027-02')
    expect(state.stage).toBe(3)

    restartIsa(state, 13_000 * MAN)
    expect(state.accounts.isa).toEqual({ opened: true, cash: 0, holdings: [], deposits: [] })
    expect(state.stage).toBe(3) // 달이 바뀌기 전까지는 그대로
    expect(nextStage(state)).toBe(2)
    rollMonth(state, '2027-03')
    expect(state.stage).toBe(2)
    expect(ids(state, '2027-03')).toContain('deposit:isa')
    expect(ids(state, '2027-03')).toContain('auto:2')
  })

  it('연속 기록은 빠진 달에서 끊긴다', () => {
    expect(streak(['2027-01', '2027-02'], '2027-03')).toBe(2)
    expect(streak(['2027-01', '2027-02'], '2027-04')).toBe(0)
    expect(streak(['2026-12', '2027-01'], '2027-01')).toBe(2)
    expect(prevMonth('2027-01')).toBe('2026-12')
  })

  it('경험치 100마다 레벨이 오른다', () => {
    expect(levelOf(0)).toBe(1)
    expect(levelOf(99)).toBe(1)
    expect(levelOf(100)).toBe(2)
  })
})

describe('요약', () => {
  const prices: Prices = { asOf: '2027-03-02', items: { '000001': { name: '테스트 ETF', price: 110_000 } } }

  it('돌려받는 세금과 불어난 돈을 합쳐 덤을 계산한다', () => {
    const state = emptyState()
    finishOnboarding(state, sample, '2027-01')
    completeDeposit(state, '2027-01', '2027-01-25', 'pension', 600 * MAN)
    completeDeposit(state, '2027-01', '2027-01-25', 'irp', 300 * MAN)
    completeDeposit(state, '2027-01', '2027-01-25', 'isa', 1_000 * MAN)
    completeBuy(state, '2027-01', 'isa', [{ code: '000001', qty: 100 }], 0)

    const s = summarize(state, prices, '2027')
    expect(s.total).toBe(2_000 * MAN) // 연금 600 + IRP 300 + ISA 평가액 1,100
    expect(s.profit).toBe(100 * MAN)
    expect(s.creditBase).toBe(900 * MAN)
    expect(s.creditThisYear).toBe(1_188_000)
    expect(s.isaPaidThisYear).toBe(1_000 * MAN)
    expect(s.isaSaved).toBe(154_000)
    // ISA에서 아낀 세금은 불어난 돈 100만원 안에 이미 들어 있으므로 또 더하지 않는다
    expect(s.bonus).toBe(1_188_000 + 100 * MAN)
  })

  it('지난해 세액공제는 누적에만 들어간다', () => {
    const state = emptyState()
    finishOnboarding(state, sample, '2027-12')
    completeDeposit(state, '2027-12', '2027-12-20', 'pension', 600 * MAN)
    const s = summarize(state, null, '2028')
    expect(s.creditThisYear).toBe(0)
    expect(s.creditAllYears).toBe(792_000)
  })

  it('시세를 모르는 상품은 0원으로 본다', () => {
    const state = emptyState()
    finishOnboarding(state, sample, '2027-01')
    completeBuy(state, '2027-01', 'stock', [{ code: '999999', qty: 10 }], 5 * MAN)
    expect(summarize(state, prices, '2027').total).toBe(5 * MAN)
  })

  it('해지한 ISA에서 불어난 돈은 새 계좌로 다시 시작한 뒤에도 남는다', () => {
    const state = emptyState()
    finishOnboarding(state, sample, '2027-01')
    completeDeposit(state, '2027-01', '2027-01-25', 'isa', 1_000 * MAN)
    completeBuy(state, '2027-01', 'isa', [{ code: '000001', qty: 100 }], 0)
    expect(summarize(state, prices, '2027').profit).toBe(100 * MAN)

    // 평가액 1,100만원이던 계좌를 해지하고 1,090만원을 받았다
    restartIsa(state, 1_090 * MAN)
    const s = summarize(state, prices, '2027')
    expect(s.total).toBe(0)
    expect(s.profit).toBe(90 * MAN)
    expect(s.bonus).toBe(90 * MAN)
    expect(s.isaPaidThisYear).toBe(0)
    expect(s.isaSaved).toBe(0)

    // 새 계좌에서 불어난 돈과 합쳐진다
    completeDeposit(state, '2027-02', '2027-02-25', 'isa', 1_000 * MAN)
    completeBuy(state, '2027-02', 'isa', [{ code: '000001', qty: 100 }], 0)
    expect(summarize(state, prices, '2027').profit).toBe(190 * MAN)

    // 두 번째로 해지할 때는 넣은 돈보다 적게 받았다
    restartIsa(state, 950 * MAN)
    expect(summarize(state, prices, '2027').profit).toBe(40 * MAN)

    // 모두 지우고 다시 시작하면 남겨 둔 돈도 지워진다
    Object.assign(state, emptyState())
    expect(summarize(state, prices, '2027').profit).toBe(0)
  })
})

describe('금액 표시', () => {
  it('만원 단위로 읽기 쉽게', () => {
    expect(man(500_000)).toBe('50만원')
    expect(man(1_188_000)).toBe('118만 8천원')
    expect(man(66_000)).toBe('6만 6천원')
    expect(man(99_999_600)).toBe('1억원')
    expect(man(123_450_000)).toBe('1억 2,345만원')
    expect(man(100_000_000)).toBe('1억원')
    expect(man(5_000)).toBe('5,000원')
    expect(man(0)).toBe('0원')
    expect(man(-120_000)).toBe('−12만원')
  })
  it('부호와 정확한 금액', () => {
    expect(signedMan(350_000)).toBe('+35만원')
    expect(signedMan(-120_000)).toBe('−12만원')
    expect(won(1_188_000)).toBe('1,188,000원')
  })
})

describe('백업 파일', () => {
  it('이 앱의 데이터만 받아들인다', () => {
    const state = emptyState()
    expect(parseState(JSON.stringify(state))).toEqual(state)
    expect(() => parseState('{"version":2}')).toThrow()
    expect(() => parseState('not json')).toThrow()
  })
  it('예전에 저장해서 없는 항목은 처음 값으로 채운다', () => {
    const { realized, ...old } = emptyState()
    expect(realized).toBe(0)
    expect(parseState(JSON.stringify(old))).toEqual(emptyState())
  })
})
