import type { MonthSummary } from '@/lib/types'
import { monthLabel, compactMoney } from '@/lib/finance'

export function BalanceChart({
  rows,
  tone = 'light',
  height = 236,
  showAxis = true,
}: {
  rows: MonthSummary[]
  tone?: 'light' | 'dark'
  height?: number
  showAxis?: boolean
}) {
  const W = 680
  const H = height
  const padL = showAxis ? 8 : 6
  const padR = 8
  const padT = 14
  const padB = showAxis ? 6 : 6

  const values = rows.map((r) => r.endBalance)
  const min = Math.min(0, ...values)
  const max = Math.max(...values, 1)
  const span = max - min || 1
  const x = (i: number) =>
    padL + (rows.length <= 1 ? 0 : (i * (W - padL - padR)) / (rows.length - 1))
  const y = (v: number) => padT + (1 - (v - min) / span) * (H - padT - padB)

  const line = rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(r.endBalance).toFixed(1)}`).join(' ')
  const area = `${line} L${x(rows.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`
  const zeroY = min < 0 ? y(0) : null

  // `tone="dark"` marks a chart drawn on the pine panel, so it is painted in the
  // panel's foreground — not in the style's "light-on-dark" colour.
  const onPanel = 'var(--db-forest-ink)'
  const stroke = tone === 'dark' ? onPanel : 'var(--db-chart-line)'
  const fillA = tone === 'dark' ? 'var(--db-on-forest-fill)' : 'var(--db-chart-fill-a)'
  const fillB =
    tone === 'dark'
      ? 'color-mix(in oklab, var(--db-forest-ink) 0%, transparent)'
      : 'var(--db-chart-fill-b)'
  const grid = tone === 'dark' ? 'var(--db-forest-rule)' : 'var(--db-chart-grid)'
  const id = tone === 'dark' ? 'fill-dark' : 'fill-light'

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ height: 'auto', display: 'block' }}
        role="img"
        aria-label="Projected balance by month"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillA} />
            <stop offset="100%" stopColor={fillB} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={padL}
            x2={W - padR}
            y1={padT + f * (H - padT - padB)}
            y2={padT + f * (H - padT - padB)}
            stroke={grid}
            strokeWidth="1"
            strokeDasharray="1 4"
          />
        ))}
        {zeroY !== null && (
          <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY} stroke={grid} strokeWidth="1.5" />
        )}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        {rows.map((r, i) =>
          i === 0 || i === rows.length - 1 ? (
            <circle key={r.month} cx={x(i)} cy={y(r.endBalance)} r="3.2" fill={stroke} />
          ) : null,
        )}
      </svg>
      {showAxis && (
        <div className="mt-2 flex justify-between text-[11px] text-faint">
          {rows.map((r, i) =>
            i % Math.max(1, Math.ceil(rows.length / 6)) === 0 || i === rows.length - 1 ? (
              <span key={r.month} className={i === 0 ? 'text-left' : i === rows.length - 1 ? 'text-right' : ''}>
                {monthLabel(r.month, { short: true })}
              </span>
            ) : null,
          )}
        </div>
      )}
    </div>
  )
}

export function MiniSpark({ rows, className = '' }: { rows: MonthSummary[]; className?: string }) {
  const W = 220
  const H = 54
  const values = rows.map((r) => r.endBalance)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (i: number) => (i * W) / Math.max(1, rows.length - 1)
  const y = (v: number) => 4 + (1 - (v - min) / span) * (H - 8)
  const d = rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(r.endBalance).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" preserveAspectRatio="none">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx={W} cy={y(values[values.length - 1])} r="2.6" fill="currentColor" />
    </svg>
  )
}

export function BarChart({ rows }: { rows: MonthSummary[] }) {
  const max = Math.max(...rows.map((r) => Math.max(r.income, r.spent + r.upcoming + r.savings)), 1)
  return (
    <div aria-hidden="true">
      <div className="flex h-40 items-end gap-[6px] border-b border-hair">
        {rows.map((r) => {
          const inc = (r.income / max) * 100
          const out = ((r.spent + r.upcoming + r.savings) / max) * 100
          return (
            <div key={r.month} className="group relative flex h-full flex-1 items-end justify-center gap-[2px]">
              <div
                className="w-1/3 max-w-[12px] transition-colors"
                style={{ height: `${inc}%`, background: 'var(--db-bar-muted)' }}
                title={`Income ${compactMoney(r.income)}`}
              />
              <div
                className="w-1/3 max-w-[12px] bg-pine transition-colors group-hover:bg-pine-soft"
                style={{ height: `${out}%` }}
                title={`Outgoings ${compactMoney(r.spent + r.upcoming + r.savings)}`}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-[6px] text-[10px] text-faint">
        {rows.map((r) => (
          <span key={r.month} className="flex-1 truncate text-center">
            {monthLabel(r.month, { short: true }).split(' ')[0]}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Track({
  value,
  tone = 'pine',
  className = '',
  height,
}: {
  value: number
  tone?: 'pine' | 'ochre' | 'brick' | 'cream' | 'moss'
  className?: string
  height?: number
}) {
  const colors: Record<string, string> = {
    pine: 'bg-pine',
    ochre: 'bg-ochre',
    brick: 'bg-brick',
    cream: 'bg-[var(--db-on-forest)]',
    moss: 'bg-moss',
  }
  return (
    <div className={`track ${className}`} style={height ? { height } : undefined}>
      <span className={colors[tone]} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function Ring({ percent, size = 56 }: { percent: number; size?: number }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--db-ring-track)" strokeWidth="4" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--db-pine)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${(percent / 100) * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  )
}
