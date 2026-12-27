import type { CSSProperties } from 'react'

const TILTS = [-9, -4, 3, -7, 5, -2, 7]

/** 통장에 찍어 주던 날짜 도장. 끝낸 할 일마다 하나씩 찍힌다. */
export function Stamp({ id, top, date, fresh }: { id: string; top: string; date: string; fresh?: boolean }) {
  // 손으로 찍은 것처럼 도장마다 기울기를 조금씩 다르게 한다
  let hash = 0
  for (const ch of id) hash += ch.charCodeAt(0)
  const style = { '--tilt': `${TILTS[hash % TILTS.length]}deg` } as CSSProperties

  return (
    <svg
      className={fresh ? 'stamp stamp-fresh' : 'stamp'}
      style={style}
      viewBox="0 0 60 60"
      role="img"
      aria-label={`${top} 도장`}
    >
      <circle cx="30" cy="30" r="27" />
      <path d="M4.2 22h51.6M4.2 38h51.6" />
      <text x="30" y="17.5">{top}</text>
      <text x="30" y="34.5" className="stamp-date">
        {date}
      </text>
      <text x="30" y="50">확인</text>
    </svg>
  )
}
