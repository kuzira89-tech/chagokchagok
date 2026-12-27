import { useState } from 'react'
import { ACCOUNT_KINDS, ACCOUNT_NAMES, isInvest, type AccountKind } from '../lib/types'
import type { ViewProps } from '../App'
import { setHoldings } from '../lib/store'
import { accountValue, principal, summarize } from '../lib/summary'
import { man, signedMan } from '../lib/format'
import { AccountSheet } from './AccountSheet'

export function Accounts(view: ViewProps) {
  const { state, prices, today, update } = view
  const [open, setOpen] = useState<AccountKind | null>(null)
  const summary = summarize(state, prices, today.slice(0, 4))

  return (
    <main>
      <section className="bonus">
        <h1>모은 돈</h1>
        <p className="bonus-num">{man(summary.total)}</p>
        <dl className="pairs">
          <div>
            <dt>투자로 불어난 돈</dt>
            <dd className={summary.profit < 0 ? 'down' : summary.profit > 0 ? 'up' : undefined}>
              {signedMan(summary.profit)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="block">
        <h2>통장</h2>
        <ul className="rows">
          {ACCOUNT_KINDS.map((kind) => {
            const account = state.accounts[kind]
            const value = accountValue(account, prices)
            const paid = principal(account)
            const gain = value - paid
            return (
              <li key={kind}>
                <button className="row row-btn" onClick={() => setOpen(kind)}>
                  <span className="row-text">
                    <strong>{ACCOUNT_NAMES[kind]}</strong>
                    {!account.opened && <span>아직 만들지 않았어요</span>}
                  </span>
                  <span className="row-num">
                    <b>{man(value)}</b>
                    {isInvest(kind) && paid > 0 && gain !== 0 && (
                      <span className={gain < 0 ? 'down' : 'up'}>
                        {signedMan(gain)} ({gain > 0 ? '+' : '−'}
                        {Math.abs((gain / paid) * 100).toFixed(1)}%)
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="fine">
          {prices
            ? `상품 가격은 ${prices.asOf} 종가예요. 하루 한 번 새로 받아요.`
            : '상품 가격을 아직 받지 못했어요. 인터넷에 연결되면 다시 받아요.'}
          {prices?.sample && ' 지금은 개발용 샘플 가격이라 실제와 달라요.'}
          {prices?.source && ` 출처: ${prices.source}`}
        </p>
      </section>

      {open && (
        <AccountSheet
          {...view}
          kind={open}
          onClose={() => setOpen(null)}
          onSave={(holdings, cash) => {
            update((s) => setHoldings(s, open, holdings, cash))
            setOpen(null)
          }}
        />
      )}
    </main>
  )
}
