import type { AccountKind, Prices, Profile, Risk } from './types'
import { TAX } from './tax'

/**
 * 투자성향별 주식 비율. 앱 제작자가 2026-12-26에 30/50/70으로 확정했다.
 * stockRatio는 (1) 투자 계좌 안의 주식 ETF 비율, (2) 남는 돈을 주식 계좌와
 * 목돈 통장으로 나누는 비율에 함께 쓴다.
 */
export const RISKS: Record<Risk, { name: string; line: string; stockRatio: number }> = {
  stable: { name: '안정형', line: '줄어드는 건 정말 싫어요', stockRatio: 0.3 },
  balanced: { name: '중립형', line: '조금 출렁여도 괜찮아요', stockRatio: 0.5 },
  growth: { name: '적극형', line: '크게 출렁여도 오래 기다릴 수 있어요', stockRatio: 0.7 },
}

export interface Product {
  code: string
  name: string
  role: string
}

/**
 * 예시 상품. 앱 제작자가 2026-12-26에 확정했다.
 * 주식: 미국 S&P500을 따르는 ETF 중 실부담 비용(총보수+기타비용+매매수수료)이 가장 낮은 것
 *       (금융투자협회 공시 2026-11-30 기준 0.0853%).
 * 채권: 미국 국채 30년물, 환노출형.
 */
export const STOCK_ETF: Product = { code: '360200', name: 'ACE 미국S&P500', role: '주식 ETF' }
export const BOND_ETF: Product = { code: '476760', name: 'ACE 미국30년국채액티브', role: '채권 ETF' }

/** 간단 모드의 예시 상품. 태어난 해와 상관없이 이 하나만 보여 주기로 확정했다. */
export const TDF: Product = { code: '0025N0', name: 'TIGER TDF2045 적격', role: 'TDF' }

export interface MixItem {
  product: Product
  ratio: number
}

/** 투자 계좌 하나에 담을 상품과 비율 */
export function mixFor(kind: AccountKind, profile: Profile): MixItem[] {
  if (profile.mode === 'simple') return [{ product: TDF, ratio: 1 }]
  let stock = RISKS[profile.risk].stockRatio
  if (kind === 'irp') stock = Math.min(stock, TAX.irpRiskCap)
  return [
    { product: STOCK_ETF, ratio: stock },
    { product: BOND_ETF, ratio: 1 - stock },
  ]
}

/** 이번 달 넣은 돈으로 무엇을 얼마씩 살지 (만원 단위) */
export function buyList(kind: AccountKind, profile: Profile, amount: number): { product: Product; amount: number }[] {
  const mix = mixFor(kind, profile)
  if (mix.length < 2) return mix.map((m) => ({ product: m.product, amount }))
  const first = Math.floor((amount * mix[0].ratio) / 10_000) * 10_000
  return [
    { product: mix[0].product, amount: first },
    { product: mix[1].product, amount: amount - first },
  ]
}

/**
 * 통장에 남은 현금을 플랜 비율대로 나누면 상품마다 몇 주 살 수 있는지.
 * 시세를 모르거나 1주 값이 안 되는 상품은 0주다.
 */
export function buyShares(
  kind: AccountKind,
  profile: Profile,
  cash: number,
  prices: Prices | null,
): { product: Product; qty: number; cost: number }[] {
  const mix = mixFor(kind, profile)
  // 마지막 상품이 나머지를 가져가서, 나눈 돈의 합이 현금과 같다
  let left = cash
  return mix.map(({ product, ratio }, i) => {
    const budget = i < mix.length - 1 ? Math.round(cash * ratio) : left
    left -= budget
    const price = prices?.items[product.code]?.price ?? 0
    const qty = price > 0 ? Math.floor(budget / price) : 0
    return { product, qty, cost: qty * price }
  })
}

/** 로그인 없이 종목 화면이 열리는 것을 확인한 주소 */
export function productLink(code: string): string {
  return `https://www.tossinvest.com/stocks/A${code}`
}
