import { man } from '../lib/format'

/** 한도나 목표까지 얼마나 채웠는지 보여주는 막대 */
export function Gauge({ title, value, max, caption }: { title: string; value: number; max: number; caption: string }) {
  const percent = max > 0 ? Math.min(Math.round((value / max) * 100), 100) : 100
  return (
    <div className="gauge">
      <div className="gauge-head">
        <strong>{title}</strong>
        <span>
          {man(value)} / {man(max)}
        </span>
      </div>
      <div
        className="gauge-bar"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      <p>{caption}</p>
    </div>
  )
}
