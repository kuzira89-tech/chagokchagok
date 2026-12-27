import { useCallback, useEffect, useState } from 'react'
import type { AppState, Prices } from './lib/types'
import { finishOnboarding, loadState, rollMonth, saveState } from './lib/store'
import { loadPrices } from './lib/prices'
import { localDate } from './lib/format'
import { Onboarding } from './ui/Onboarding'
import { Today } from './ui/Today'
import { Accounts } from './ui/Accounts'
import { Future } from './ui/Future'
import { PlanTab } from './ui/PlanTab'

export type Update = (mutate: (draft: AppState) => void) => void

export interface ViewProps {
  state: AppState
  prices: Prices | null
  /** YYYY-MM-DD */
  today: string
  update: Update
}

type Tab = 'today' | 'accounts' | 'future' | 'plan'
const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: '오늘' },
  { id: 'accounts', label: '통장' },
  { id: 'future', label: '미래' },
  { id: 'plan', label: '플랜' },
]

/** 홈 화면 앱은 며칠씩 켜진 채로 있으므로, 다시 볼 때와 자정이 지날 때 날짜를 확인한다 */
function useToday(): string {
  const [today, setToday] = useState(() => localDate())
  useEffect(() => {
    let timer = 0
    const check = () => {
      setToday(localDate())
      // 화면에 켜 둔 채 자정이 지나도 스스로 다음 날로 넘어가도록, 다음 자정에 다시 확인한다
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      clearTimeout(timer)
      timer = window.setTimeout(check, midnight.getTime() - Date.now())
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}

export function App() {
  const [state, setState] = useState(loadState)
  const [prices, setPrices] = useState<Prices | null>(null)
  const [tab, setTab] = useState<Tab>('today')
  const today = useToday()
  const month = today.slice(0, 7)

  const update: Update = useCallback((mutate) => {
    setState((prev) => {
      const next = structuredClone(prev)
      mutate(next)
      return next
    })
  }, [])

  useEffect(() => saveState(state), [state])
  useEffect(() => {
    loadPrices().then(setPrices)
  }, [today])
  useEffect(() => update((s) => rollMonth(s, month)), [month, update])

  if (!state.profile) {
    return (
      <Onboarding
        today={today}
        onDone={(profile) => {
          update((s) => finishOnboarding(s, profile, month))
          // 플랜 탭에서 지우고 다시 시작했을 때도 첫 화면으로 돌아온다
          setTab('today')
        }}
      />
    )
  }

  const view: ViewProps = { state, prices, today, update }
  return (
    <div className="app">
      {tab === 'today' && <Today {...view} />}
      {tab === 'accounts' && <Accounts {...view} />}
      {tab === 'future' && <Future {...view} />}
      {tab === 'plan' && <PlanTab {...view} />}
      <nav className="tabs" aria-label="화면 이동">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
