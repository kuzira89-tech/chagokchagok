const num = (n: number) => n.toLocaleString('ko-KR')

/** 정확한 금액: 1,188,000원 */
export function won(amount: number): string {
  return `${num(Math.round(amount))}원`
}

/** 읽기 쉬운 금액: 118만 8천원, 1억 2,345만원. 1만원 미만은 원 단위로. */
export function man(amount: number): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '−' : ''
  if (abs < 10_000) return `${sign}${num(Math.round(abs))}원`
  // 1억 미만은 천원 단위까지 보여준다. 반올림해서 1억이 되면 아래에서 처리한다.
  const thousands = Math.round(abs / 1_000)
  if (thousands < 100_000) {
    const rest = thousands % 10
    return `${sign}${num(Math.floor(thousands / 10))}만${rest ? ` ${rest}천` : ''}원`
  }
  const total = Math.round(abs / 10_000)
  const eok = Math.floor(total / 10_000)
  const rest = total % 10_000
  if (eok === 0) return `${sign}${num(rest)}만원`
  return `${sign}${eok}억${rest ? ` ${num(rest)}만` : ''}원`
}

/** 늘었는지 줄었는지 부호를 붙인 금액: +35만원, −12만원 */
export function signedMan(amount: number): string {
  return amount > 0 ? `+${man(amount)}` : man(amount)
}

/** 오늘 날짜 YYYY-MM-DD (기기 시간 기준) */
export function localDate(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
