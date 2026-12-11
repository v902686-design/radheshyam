import { MEASUREMENT_FIELDS } from '../lib/format'
import type { Measurements } from '../lib/types'

export type MeasurementDraft = Record<keyof Measurements, string>

export const emptyMeasurements = (): MeasurementDraft =>
  Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, ''])) as MeasurementDraft

export const toDraft = (m: Measurements): MeasurementDraft =>
  Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, String(m[f.key])])) as MeasurementDraft

export function parseMeasurements(d: MeasurementDraft): Measurements | string {
  const out: Partial<Measurements> = {}
  for (const f of MEASUREMENT_FIELDS) {
    const v = Number(d[f.key])
    if (!d[f.key] || Number.isNaN(v)) return `Enter ${f.label.toLowerCase()} in inches`
    if (v < 1 || v > 80) return `${f.label} looks out of range (inches)`
    out[f.key] = v
  }
  return out as Measurements
}

/** Simple annotated diagram showing where each measurement is taken. */
export function MeasurementGuide({ highlight }: { highlight?: string }) {
  const on = (k: string) => (highlight === k ? '#7a1f2b' : '#c9a227')
  const w = (k: string) => (highlight === k ? 3.5 : 2)
  return (
    <svg viewBox="0 0 220 300" className="h-full w-full" role="img" aria-label="Measurement guide">
      <path d="M110 22c12 0 20 9 20 21s-8 22-20 22-20-10-20-22 8-21 20-21z" fill="#efe4d3" />
      <path d="M70 75 Q110 62 150 75 L168 150 L150 156 L146 120 L150 280 L70 280 L74 120 L70 156 L52 150 Z" fill="#f5ece0" stroke="#d9c7ad" />
      <line x1="68" y1="78" x2="152" y2="78" stroke={on('shoulder')} strokeWidth={w('shoulder')} />
      <ellipse cx="110" cy="112" rx="38" ry="6" fill="none" stroke={on('bust')} strokeWidth={w('bust')} />
      <ellipse cx="110" cy="150" rx="33" ry="5" fill="none" stroke={on('waist')} strokeWidth={w('waist')} />
      <ellipse cx="110" cy="188" rx="40" ry="6" fill="none" stroke={on('hip')} strokeWidth={w('hip')} />
      <line x1="152" y1="78" x2="166" y2="150" stroke={on('sleeve_length')} strokeWidth={w('sleeve_length')} />
      <path d="M96 72 Q110 98 124 72" fill="none" stroke={on('front_neck_depth')} strokeWidth={w('front_neck_depth')} />
      <line x1="110" y1="72" x2="110" y2="90" stroke={on('back_neck_depth')} strokeWidth={w('back_neck_depth')} strokeDasharray="3 3" />
      <line x1="186" y1="76" x2="186" y2="280" stroke={on('outfit_length')} strokeWidth={w('outfit_length')} />
      <g fontSize="9" fill="#6f5f62" fontFamily="Inter, sans-serif">
        <text x="2" y="80">Shoulder</text>
        <text x="2" y="115">Bust</text>
        <text x="2" y="153">Waist</text>
        <text x="2" y="191">Hip</text>
        <text x="160" y="166">Sleeve</text>
        <text x="126" y="98">Neck</text>
        <text x="190" y="180" transform="rotate(90 190 180)">Length</text>
      </g>
    </svg>
  )
}

export default function MeasurementForm({
  value,
  onChange,
  onFocusField,
}: {
  value: MeasurementDraft
  onChange: (v: MeasurementDraft) => void
  onFocusField?: (k: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {MEASUREMENT_FIELDS.map((f) => (
        <label key={f.key} className="block">
          <span className="label">{f.label}</span>
          <div className="relative">
            <input
              className="input pr-9"
              inputMode="decimal"
              value={value[f.key]}
              onFocus={() => onFocusField?.(f.key)}
              onChange={(e) => onChange({ ...value, [f.key]: e.target.value.replace(/[^0-9.]/g, '') })}
              placeholder="0"
              title={f.hint}
            />
            <span className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">in</span>
          </div>
        </label>
      ))}
    </div>
  )
}
