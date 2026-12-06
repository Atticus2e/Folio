import { useState } from 'react'
import { CircleAlert, CircleCheck, TrendingDown, TrendingUp } from 'lucide-react'
import {
  businessRolling,
  marginByCategory,
  pnlFor,
  revenueForTargetMargin,
  suggestedDraw,
  type Pnl,
} from '@/lib/business'
import {
  currentMonth,
  monthLabel,
  monthDaysElapsed,
  daysInMonth,
  summaryFor,
} from '@/lib/finance'
import { money, compactMoney } from '@/lib/finance'
import type { Book } from '@/lib/types'
import { SectionHead } from '@/components/ui/field'
import { Track } from '@/components/charts'

/**
 * The business edition of "This month": profit and loss first, cash second.
 */
export function BusinessView({
  book,
  businessName,
  targetMargin,
  onOpenEntry,
  onGoAhead,
  onBudgets,
}: {
  book: Book
  businessName: string
  targetMargin: number
  onOpenEntry: () => void
  onGoAhead: () => void
  onBudgets: (b: Record<string, number>) => void
}) {
  const month = currentMonth()
  const pnl = pnlFor(book, month)
  const rolling = businessRolling(book, 6)
  const summary = summaryFor(book, month)
  const days = daysInMonth(month)
  const elapsed = monthDaysElapsed(month)
  const pace = Math.min(1, elapsed / days)
  const lastMonth = rolling.months[rolling.months.length - 2]
  const lastRevenue = lastMonth?.revenue ?? 0
  const delta = pnl.revenue - lastRevenue
  const margins = marginByCategory(book, month)
  const draw = suggestedDraw(pnl, targetMargin)
  const neededRevenue = revenueForTargetMargin(pnl, targetMargin)
  const marginGap = pnl.netMargin - targetMargin

  return (
    <div className="mx-auto max-w-[1220px] px-4 pb-12 sm:px-8 sm:pb-16">
      {/* headline */}
      <section className="settle-2 grid gap-8 border-b border-hair py-7 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="text-[12.5px] text-ink-soft">
            {businessName} · {monthLabel(month)}
          </p>
          <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="hero-figure font-display leading-[0.95] font-medium tracking-[-0.035em] text-ink">
              {money(pnl.netProfit)}
            </span>
            <span className="label mb-2 text-[13px] text-faint">net profit this month</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px]">
            <span className="text-ink-soft">
              Revenue{' '}
              <span className="num font-medium text-ink">{money(pnl.revenue)}</span>
            </span>
            <span className="hidden h-3 w-px bg-hair sm:block" />
            <span className="text-ink-soft">
              Gross margin{' '}
              <span className="num text-ink">{pnl.grossMargin.toFixed(1)}%</span>
            </span>
            <span className="hidden h-3 w-px bg-hair sm:block" />
            <span className="text-ink-soft">
              Net margin{' '}
              <span className={`num ${pnl.netMargin >= targetMargin ? 'text-pine' : 'text-brick'}`}>
                {pnl.netMargin.toFixed(1)}%
              </span>
            </span>
          </div>

          <div className="mt-6 max-w-[460px]">
            <div className="flex items-baseline justify-between text-[11.5px] text-faint">
              <span className="label">Month elapsed</span>
              <span className="num">
                day {elapsed} of {days}
              </span>
            </div>
            <Track value={Math.round(pace * 100)} height={4} className="mt-1.5" />
            {lastRevenue > 0 && (
              <p className="mt-2 text-[11.5px] text-faint">
                {delta >= 0 ? 'Ahead of' : 'Behind'} {monthLabel(lastMonth.month, { short: true })} by{' '}
                {money(Math.abs(delta))}
              </p>
            )}
          </div>
        </div>

        {/* P&L ladder */}
        <div className="panel rounded-[3px] border border-hair bg-card p-4">
          <div className="flex items-baseline justify-between">
            <span className="label text-[11.5px] text-faint">Profit &amp; loss</span>
            <span className="text-[11px] text-faint">{monthLabel(month, { short: true })}</span>
          </div>
          <dl className="mt-2.5 divide-y divide-hair">
            <PnlRow label="Revenue" value={pnl.revenue} strong />
            <PnlRow label="Cost of sales" value={-pnl.costOfSales} muted />
            <PnlRow label="Gross profit" value={pnl.grossProfit} strong sub={`${pnl.grossMargin.toFixed(1)}% margin`} />
            <PnlRow label="Running costs" value={-pnl.expenses} muted />
            <PnlRow label="Net profit" value={pnl.netProfit} strong positive={pnl.netProfit >= 0} />
          </dl>
          <div className="mt-3 flex items-center justify-between border-t border-hair pt-2.5">
            <span className="text-[11.5px] text-ink-soft">Owner draw</span>
            <span className="num text-[12.5px] text-ink">{money(pnl.drawings)}</span>
          </div>
        </div>
      </section>

      {/* middle grid */}
      <div className="mt-8 grid gap-9 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <SectionHead title="Profit by month" note="six months around today" />
          <div className="mt-4">
            <ProfitBars months={rolling.months} />
          </div>

          <div className="mt-6 hidden grid-cols-2 gap-x-4 gap-y-4 sm:grid sm:gap-4">
            <Stat label="Six-month revenue" value={money(rolling.revenue)} note={`${rolling.grossMargin.toFixed(1)}% gross`} />
            <Stat
              label="Six-month profit"
              value={money(rolling.netProfit)}
              note={rolling.trend === 'up' ? 'trending up' : rolling.trend === 'down' ? 'trending down' : 'steady'}
              tone={rolling.netProfit >= 0 ? 'pine' : 'brick'}
              icon={
                rolling.trend === 'up' ? (
                  <TrendingUp className="size-3.5" />
                ) : rolling.trend === 'down' ? (
                  <TrendingDown className="size-3.5" />
                ) : null
              }
            />
          </div>

          <SectionHead title="Margin by revenue source" note="this month" right={
            <button onClick={onOpenEntry} className="focusable text-[11.5px] text-pine hover:underline">
              Add revenue
            </button>
          } />
          <div className="mt-3">
            {margins.length === 0 ? (
              <p className="text-[12px] text-faint">No revenue lines yet this month.</p>
            ) : (
              <ul className="divide-y divide-hair">
                {margins.map((m) => (
                  <li key={m.category} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[12.5px] text-ink">{m.category}</span>
                      <span className="num text-[12px] text-ink">{money(m.revenue)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Track value={Math.max(0, Math.min(100, m.margin))} height={4} />
                      <span className="num w-12 shrink-0 text-right text-[10.5px] text-faint">
                        {m.margin.toFixed(0)}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* right column */}
        <div className="flex flex-col gap-9">
          <section className="panel-forest rounded-[3px] bg-forest px-5 py-5 text-forest-ink">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[19px] font-medium">Draw &amp; target</h2>
              <button onClick={onGoAhead} className="focusable text-[11.5px] text-forest-ink/70 hover:text-forest-ink">
                Open forecast
              </button>
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="hero-figure-sm font-display leading-none font-medium">
                {money(draw)}
              </span>
              <span className="text-[11.5px] text-forest-ink/65">available to draw</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-forest-rule pt-3 text-[11.5px]">
              <div>
                <p className="label text-forest-ink/60">Above {targetMargin}% target</p>
                <p className="num mt-0.5 text-[13px]">{money(pnl.netProfit - (pnl.revenue * targetMargin) / 100)}</p>
              </div>
              <div>
                <p className="label text-forest-ink/60">Revenue for {targetMargin}%</p>
                <p className="num mt-0.5 text-[13px]">
                  {Number.isFinite(neededRevenue) ? money(Math.round(neededRevenue)) : '—'}
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-forest-ink/70">
              {marginGap >= 0 ? (
                <CircleCheck className="size-3 shrink-0" />
              ) : (
                <CircleAlert className="size-3 shrink-0" />
              )}
              {Math.abs(marginGap).toFixed(1)} points {marginGap >= 0 ? 'above' : 'below'} target
            </p>
          </section>

          <section>
            <SectionHead title="Cash &amp; commitments" note="this month" />
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <Stat label="Cash in" value={money(summary.income)} note={`${money(pnl.cashIn)} received`} />
              <Stat label="Cash out" value={money(summary.spent + summary.upcoming)} note={`${money(summary.upcoming)} still due`} />
              <Stat label="Cash on hand" value={money(book.openingBalance + summary.net)} note="opening plus net" />
              <Stat label="Best month" value={rolling.best ? money(rolling.best.netProfit) : '—'} note={rolling.best ? monthLabel(rolling.best.month, { short: true }) : ''} />
            </dl>
          </section>

          <section className="flex items-baseline justify-between gap-3 border-t border-hair pt-3.5">
            <span className="text-[12px] text-ink-soft">Running costs</span>
            <button
              onClick={() => onBudgets(book.budgets)}
              className="focusable text-[11.5px] text-pine hover:underline"
            >
              Set budgets
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

function PnlRow({
  label,
  value,
  strong,
  muted,
  sub,
  positive,
}: {
  label: string
  value: number
  strong?: boolean
  muted?: boolean
  sub?: string
  positive?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[7px]">
      <dt className={`text-[12px] ${strong ? 'text-ink' : 'text-ink-soft'}`}>
        {label}
        {sub && <span className="ml-1.5 text-[10.5px] text-faint">{sub}</span>}
      </dt>
      <dd
        className={`num text-[13px] ${
          muted ? 'text-ink-soft' : positive === false ? 'text-brick' : strong ? 'text-ink' : 'text-ink'
        }`}
      >
        {value < 0 ? `−${money(Math.abs(value))}` : money(value)}
      </dd>
    </div>
  )
}

function ProfitBars({ months }: { months: Pnl[] }) {
  const max = Math.max(...months.map((m) => Math.max(m.revenue, m.costOfSales + m.expenses)), 1)
  return (
    <div aria-hidden="true">
      <div className="flex h-40 items-end gap-[6px] border-b border-hair">
        {months.map((m) => {
          const rev = (m.revenue / max) * 100
          const cost = ((m.costOfSales + m.expenses) / max) * 100
          return (
            <div key={m.month} className="group relative flex h-full flex-1 items-end justify-center gap-[2px]">
              <div
                className="w-1/3 max-w-[12px] transition-colors"
                style={{ height: `${rev}%`, background: 'var(--db-bar-muted)' }}
                title={`Revenue ${compactMoney(m.revenue)}`}
              />
              <div
                className="w-1/3 max-w-[12px] bg-pine transition-colors group-hover:bg-pine-soft"
                style={{ height: `${cost}%` }}
                title={`Costs ${compactMoney(m.costOfSales + m.expenses)}`}
              />
            </div>
          )
        })}
      </div>
      <div className="label mt-2 flex justify-between text-[10.5px] text-faint">
        <span>{monthLabel(months[0].month, { short: true })}</span>
        <span>{monthLabel(months[months.length - 1].month, { short: true })}</span>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  note,
  tone,
  icon,
}: {
  label: string
  value: string
  note?: string
  tone?: 'pine' | 'brick'
  icon?: React.ReactNode
}) {
  return (
    <div>
      <div className="label flex items-center gap-1 text-[11.5px] text-faint">
        {label}
        {icon}
      </div>
      <div
        className={`num mt-1 text-[19px] leading-none font-medium ${
          tone === 'pine' ? 'text-pine' : tone === 'brick' ? 'text-brick' : 'text-ink'
        }`}
      >
        {value}
      </div>
      {note && <div className="label mt-1 text-[10.5px] text-faint">{note}</div>}
    </div>
  )
}
