interface NumberFieldProps {
  label: string
  unit: string
  value: number | null
  onChange: (value: number | null) => void
  hint?: string
  autoFocus?: boolean
  /** 쉼표를 붙이지 않는다 (연도) */
  plain?: boolean
}

/** 천 단위 쉼표가 붙는 숫자 입력 칸 */
export function NumberField({ label, unit, value, onChange, hint, autoFocus, plain }: NumberFieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="field-box">
        <input
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value === null ? '' : plain ? String(value) : value.toLocaleString('ko-KR')}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            onChange(digits === '' ? null : Number(digits))
          }}
        />
        <span className="field-unit">{unit}</span>
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

interface ChoicesProps<T extends string> {
  label: string
  value: T | null
  options: { value: T; title: string; line: string }[]
  onChange: (value: T) => void
}

/** 여러 개 중 하나를 고르는 목록 */
export function Choices<T extends string>({ label, value, options, onChange }: ChoicesProps<T>) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className="choice"
          onClick={() => onChange(o.value)}
        >
          <strong>{o.title}</strong>
          <span>{o.line}</span>
        </button>
      ))}
    </div>
  )
}
