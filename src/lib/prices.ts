import type { Prices } from './types'

const CACHE_KEY = 'mysisterplan:prices'

/** 하루 한 번 갱신되는 시세 파일을 받는다. 못 받으면 마지막으로 받은 시세를 쓴다. */
export async function loadPrices(): Promise<Prices | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}prices.json`, { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    const prices: Prices = await res.json()
    localStorage.setItem(CACHE_KEY, JSON.stringify(prices))
    return prices
  } catch {
    const cached = localStorage.getItem(CACHE_KEY)
    return cached ? JSON.parse(cached) : null
  }
}
