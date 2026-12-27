import { useState } from 'react'
import { ACCOUNT_NAMES, isInvest, type AccountKind, type Holding } from '../lib/types'
import type { ViewProps } from '../App'
import { addDeposit, restartIsa } from '../lib/store'
import { buyList, buyShares, productLink } from '../lib/presets'
import { accountValue, holdingValue, principal } from '../lib/summary'
import { man, signedMan, won } from '../lib/format'
import { NumberField } from './fields'
import { Sheet } from './Sheet'

const MAN = 10_000

interface Props extends ViewProps {
  kind: AccountKind
  /** 이번 달에 살 금액. 있으면 '상품 사기' 할 일로 연 것이다. */
  buyAmount?: number
  onSave: (holdings: Holding[], cash: number) => void
  onClose: () => void
}

/** 통장 하나의 잔액, 가진 상품, 넣은 돈 기록을 보고 고친다 */
export function AccountSheet({ kind, state, prices, today, update, buyAmount, onSave, onClose }: Props) {
  const account = state.accounts[kind]
  const invest = isInvest(kind)
  const toBuy = buyAmount ? buyList(kind, state.profile!, buyAmount) : []
  // 남은 현금으로 몇 주 살 수 있는지. 창을 열 때 한 번만 계산해서, 이대로 산 뒤의 숫자를 아래 칸에 미리 적어 둔다.
  const [shares] = useState(() => (buyAmount ? buyShares(kind, state.profile!, account.cash, prices) : []))
  const counted = shares.some((s) => s.qty > 0)
  const priced = toBuy.every((item) => prices?.items[item.product.code])
  const buyLines = counted
    ? shares.map((s) => ({ product: s.product, main: `${s.qty}주`, sub: s.qty > 0 ? `약 ${man(s.cost)}` : '' }))
    : toBuy.map((item) => ({ product: item.product, main: man(item.amount), sub: '' }))

  const [cash, setCash] = useState<number | null>(() => account.cash - shares.reduce((sum, s) => sum + s.cost, 0))
  const [holdings, setHoldings] = useState<Holding[]>(() => {
    const list = account.holdings.map((h) => ({ ...h }))
    for (const { product, qty } of shares) {
      const held = list.find((h) => h.code === product.code)
      if (held) held.qty += qty
      else list.push({ code: product.code, qty })
    }
    return list
  })
  const [query, setQuery] = useState('')
  const [extra, setExtra] = useState<number | null>(null)
  // ISA를 해지하고 새로 만들었을 때: 받은 돈을 묻는 칸을 열었는지, 거기 적은 금액
  const [restarting, setRestarting] = useState(false)
  const [payout, setPayout] = useState<number | null>(null)
  const paid = principal(account)

  const nameOf = (code: string) =>
    prices?.items[code]?.name ?? toBuy.find((item) => item.product.code === code)?.product.name ?? code

  const q = query.trim().toLowerCase()
  const matches =
    q && prices
      ? Object.entries(prices.items)
          .filter(([code, item]) => item.name.toLowerCase().includes(q) || code.toLowerCase().startsWith(q))
          .filter(([code]) => !holdings.some((h) => h.code === code))
          .slice(0, 6)
      : []

  const setQty = (code: string, qty: number | null) =>
    setHoldings((list) => list.map((h) => (h.code === code ? { ...h, qty: qty ?? 0 } : h)))

  const recordExtra = () => {
    const amount = extra! * MAN
    update((s) => addDeposit(s, kind, today, amount))
    setCash((c) => (c ?? 0) + amount)
    setExtra(null)
  }

  const removeDeposit = (id: string) =>
    update((s) => {
      const target = s.accounts[kind]
      target.deposits = target.deposits.filter((d) => d.id !== id)
    })

  return (
    <Sheet title={ACCOUNT_NAMES[kind]} onClose={onClose}>
      {toBuy.length > 0 && (
        <>
          <h3>이번 달에 살 것</h3>
          <ul className="lines">
            {buyLines.map(({ product, main, sub }) => (
              <li key={product.code}>
                <span>
                  {product.name}
                  <small>
                    {product.role}, 종목코드 {product.code}
                  </small>
                  <a href={productLink(product.code)} target="_blank" rel="noreferrer">
                    종목 보기
                  </a>
                </span>
                <b>
                  {main}
                  {sub && <small>{sub}</small>}
                </b>
              </li>
            ))}
          </ul>
          {counted ? (
            <p className="fine">
              수량은 남은 현금을 {prices!.asOf} 종가로 나눠 계산했어요. 증권사 앱에서 종목코드로 찾아 사고, 아래에 미리
              적어 둔 숫자가 그 앱과 다르면 고쳐요.
            </p>
          ) : (
            <p className="fine">
              증권사 앱에서 종목코드로 찾아 사고, 그 앱에 보이는 대로 아래에 적어요.
              {priced &&
                ' 남은 현금이 1주 값보다 적어서 몇 주 살지는 계산하지 못했어요. 이번 달 돈을 넣었다면 "넣었어요"부터 눌러요.'}
            </p>
          )}
        </>
      )}

      <NumberField label={invest ? '남은 현금 (예수금)' : '잔액'} unit="원" value={cash} onChange={setCash} />

      {invest && (
        <>
          <h3>가진 상품</h3>
          {holdings.length === 0 && <p className="fine">아직 없어요. 아래에서 찾아 추가해요.</p>}
          {holdings.map((h) => {
            const price = prices?.items[h.code]?.price
            return (
              <NumberField
                key={h.code}
                label={nameOf(h.code)}
                unit="주"
                value={h.qty || null}
                onChange={(qty) => setQty(h.code, qty)}
                hint={
                  price
                    ? `1주에 ${won(price)}, 지금 ${man(holdingValue(h, prices))}어치`
                    : '시세를 아직 받지 못한 상품이에요'
                }
              />
            )
          })}
          <label className="field">
            <span className="field-label">상품 추가</span>
            <span className="field-box">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이름이나 종목코드"
                autoComplete="off"
              />
            </span>
            {q && matches.length === 0 && (
              <span className="field-hint">{prices ? '찾는 상품이 없어요' : '시세를 받아야 찾을 수 있어요'}</span>
            )}
          </label>
          {matches.length > 0 && (
            <ul className="matches">
              {matches.map(([code, item]) => (
                <li key={code}>
                  <button
                    type="button"
                    onClick={() => {
                      setHoldings((list) => [...list, { code, qty: 0 }])
                      setQuery('')
                    }}
                  >
                    {item.name} <small>{code}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <button className="btn btn-wide" onClick={() => onSave(holdings, cash ?? 0)}>
        {buyAmount ? '저장하고 도장 찍기' : '저장'}
      </button>

      {kind === 'isa' && (
        <>
          <h3>만기</h3>
          <label className="field">
            <span className="field-label">가입할 때 정한 만기일</span>
            <span className="field-box">
              <input
                type="date"
                value={account.maturity ?? ''}
                onChange={(e) => {
                  const maturity = e.target.value || undefined
                  update((s) => {
                    s.accounts.isa.maturity = maturity
                  })
                }}
              />
            </span>
            <span className="field-hint">
              적어 두면 연장할 때가 되면 알려 드려요. 고르면 바로 저장되고, 연장한 뒤에는 새 날짜로 고쳐요.
            </span>
          </label>
        </>
      )}

      <h3>넣은 돈 기록</h3>
      <p className="fine">
        지금까지 {man(principal(account))} 넣었어요. 기록을 지워도 잔액은 그대로라서, 잔액은 위에서 직접 고쳐요.
      </p>
      <ul className="lines">
        {[...account.deposits].reverse().map((d) => (
          <li key={d.id}>
            <span>{d.date}</span>
            <b>{man(d.amount)}</b>
            <button type="button" className="link" onClick={() => removeDeposit(d.id)}>
              지우기
            </button>
          </li>
        ))}
      </ul>
      <NumberField label="플랜과 따로 넣은 돈" unit="만원" value={extra} onChange={setExtra} />
      <button type="button" className="btn btn-quiet btn-wide" disabled={!extra} onClick={recordExtra}>
        오늘 날짜로 기록하기
      </button>

      {kind === 'isa' && account.opened && (
        <>
          <h3>해지하고 새로 만들었다면</h3>
          {restarting ? (
            <>
              <NumberField
                label="해지하고 받은 돈"
                unit="원"
                value={payout}
                onChange={setPayout}
                hint={
                  payout === null
                    ? '증권사 앱에 보이는 금액을 적어요.'
                    : `증권사 앱에 보이는 금액으로 고쳐요. 넣은 돈 ${man(paid)}을 뺀 ${signedMan(payout - paid)}이 "투자로 불어난 돈"에 남아요.`
                }
              />
              <p className="fine">
                ISA의 잔액, 가진 상품, 넣은 돈 기록, 만기일을 지워요. 지운 내용은 되돌릴 수 없어요. 받은 돈을 새 ISA나
                다른 통장에 넣었다면, 그 통장의 "플랜과 따로 넣은 돈"에 적어요.
              </p>
              <button
                type="button"
                className="btn btn-wide"
                disabled={payout === null}
                onClick={() => {
                  update((s) => restartIsa(s, payout!))
                  onClose()
                }}
              >
                지우고 다시 시작하기
              </button>
            </>
          ) : (
            <>
              <p className="fine">
                ISA를 해지하고 새 ISA를 만든 뒤에 눌러요. 여기 적어 둔 내용을 지우고 새 계좌로 다시 시작해요.
              </p>
              <button
                type="button"
                className="btn btn-quiet btn-wide"
                onClick={() => {
                  // 적어 둔 잔액이 없으면 비워 둔다. 0원인 채로 누르면 넣은 돈을 모두 잃은 것으로 남기 때문이다.
                  setPayout(accountValue(account, prices) || null)
                  setRestarting(true)
                }}
              >
                새 ISA로 다시 시작하기
              </button>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}
