import { ArrowUpRight, CircleAlert, CircleCheck } from 'lucide-react'
import { CATEGORY_COLORS, compactMoney, currentBalance, daysInMonth, money, smartMoney, monthDaysElapsed, monthLabel, monthLines, summaryFor, todayISO, goalStatus } from '@/lib/finance'
import type { Book } from '@/lib/types'
import { BalanceChart, BarChart, MiniSpark, Track } from '@/components/charts'
import { SectionHead } from '@/components/ui/field'
import { BudgetDialog } from '@/components/BudgetDialog'
import { useState } from 'react'

export function MonthView({
  book,
  onOpenEntry,
  onGoAhead,
  onGoGoals,
  onBudgets,
}: {
  book: Book
  onOpenEntry: () => void
  onGoAhead: () => void
  onGoGoals: () => void
  onBudgets: (b: Record<string, number>) => void
}) {
  const today = todayISO()
  const month = today.slice(0, 7)
  const s = summaryFor(book, month)
  const days = daysInMonth(month)
  const elapsed = monthDaysElapsed(month)
  const pace = elapsed / days
  const balance = currentBalance(book)
  const endOfMonth = balance + s.net

  const lines = monthLines(book, month)
  const dueSoon = lines.filter((l) => l.type === 'expense' && l.date >= today && l.date !== today)
  const recent = lines.filter((l) => l.type !== 'income' ? l.date < today : l.date < today).slice(-6).reverse()
  const leftToSpend = s.income - s.spent - s.upcoming - s.savings

  // A brand-new book: no lines, no rules, no goals.
  const started = book.entries.length > 0 || book.recurring.length > 0
  const activeGoals = book.goals.slice(0, 3)
  const [budgetOpen, setBudgetOpen] = useState(false)

  return (
    <div className="mx-auto max-w-[1220px] px-4 pb-12 sm:px-8 sm:pb-16">
      {/* headline band */}
      <section className="settle-2 grid gap-8 border-b border-hair py-7 lg:grid-cols-[1.15fr_1fr]">
        <div>
          {started ? (
            <p className="text-[12.5px] text-ink-soft">
              You have <span className="font-medium text-ink">{money(leftToSpend)}</span> left to
              spend or set aside in {monthLabel(month).split(' ')[0]}.
            </p>
          ) : (
            <p className="text-[12.5px] text-ink-soft">
              Nothing written yet. Add your first line to see the month take shape.
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="hero-figure font-display leading-[0.95] font-medium tracking-[-0.035em] text-ink">
              {money(balance)}
            </span>
            <span className="label mb-2 text-[13px] text-faint">cash on hand</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px]">
            <span className="text-ink-soft">
              Projected month end{' '}
              <span className={`num font-medium ${s.net >= 0 ? 'text-pine' : 'text-brick'}`}>
                {money(endOfMonth)}
              </span>
            </span>
            <span className="hidden h-3 w-px bg-hair sm:block" />
            <span className="text-ink-soft">
              Set aside for goals <span className="num text-ink">{money(s.savings)}</span>
            </span>
          </div>

          <div className="mt-6 max-w-[440px]">
            <div className="flex items-baseline justify-between text-[11.5px] text-faint">
              <span className="label">Month elapsed</span>
              <span className="num">
                day {elapsed} of {days}
              </span>
            </div>
            <div className="mt-1.5 h-[3px] bg-paper-deep">
              <div className="h-full bg-ink/45" style={{ width: `${Math.round(pace * 100)}%` }} />
            </div>
            {s.spent > s.income * pace && (
              <p className="mt-2 text-[11.5px] text-brick">Spending is ahead of the month.</p>
            )}
          </div>
        </div>

        <div className="panel grid grid-cols-2 gap-x-4 gap-y-4 self-start rounded-[3px] border border-hair bg-card p-3.5 sm:gap-x-5 sm:p-4">
          <Cell label="Money in" value={money(s.income)} note="booked + expected" tone="pine" />
          <Cell label="Money out" value={money(s.spent + s.upcoming)} note={`${money(s.upcoming)} still due`} />
          <Cell
            label="Free after goals"
            value={money(s.income - s.spent - s.upcoming - s.savings)}
            note={`${money(s.savings)} earmarked`}
            tone={s.income - s.spent - s.upcoming - s.savings >= 0 ? 'pine' : 'brick'}
          />
          <Cell
            label="Kept this month"
            value={money(s.income - s.spent - s.upcoming)}
            note={`${Math.round(((s.income - s.spent - s.upcoming) / Math.max(1, s.income)) * 100)}% of income`}
          />
          <div className="col-span-2 mt-1 flex items-center justify-between border-t border-hair pt-3">
            <div className="flex items-center gap-2 text-[12px] text-ink-soft">
              {s.net >= 0 ? (
                <CircleCheck className="size-[15px] text-pine" />
              ) : (
                <CircleAlert className="size-[15px] text-brick" />
              )}
              {s.net >= 0 ? 'On plan for the month' : 'Short this month'}
            </div>
            <button onClick={onGoAhead} className="focusable flex items-center gap-0.5 text-[12px] text-pine hover:underline">
              Look ahead <ArrowUpRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-x-10 gap-y-9 py-8 lg:grid-cols-[1.15fr_1fr]">
        {/* left column */}
        <div className="flex flex-col gap-9">
          <section>
            <SectionHead
              title="Where it went"
              note={`${monthLabel(month)}, ${lines.filter((l) => l.type === 'expense').length} lines`}
            />
            <div className="mt-4">
              <BarChart rows={[...Array(6)].map((_, i) => summaryFor(book, monthKey(month, i - 2)))} />
              <div className="label mt-3 flex items-center gap-4 text-[11.5px] text-faint">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2" style={{ background: 'var(--db-bar-muted)' }} /> money in
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-pine" /> money out
                </span>
                <span className="ml-auto">six months around today</span>
              </div>
            </div>
          </section>

          <section>
            <SectionHead title="Coming up" note="scheduled before the month closes" right={
              <button onClick={onOpenEntry} className="text-[12px] text-pine hover:underline">Add a line</button>
            } />
            {dueSoon.length === 0 ? (
              <p className="py-5 text-[13px] text-muted-foreground">
                Nothing else scheduled.
              </p>
            ) : (
              <ul className="mt-1">
                {dueSoon.slice(0, 5).map((l) => (
                  <li key={l.key} className="ledger-row flex items-baseline gap-3 border-b border-hair/70 py-2.5">
                    <span className="num w-[42px] shrink-0 text-[11.5px] text-faint">
                      {l.date.slice(8)} {monthLabel(month, { short: true }).split(' ')[0]}
                    </span>
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="truncate text-[13.5px] text-ink">{l.label}</span>
                      {l.recurring && <span className="shrink-0 text-[10.5px] text-faint">recurring</span>}
                    </span>
                    <span className="num shrink-0 text-[13px] text-ink">{smartMoney(l.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <SectionHead
              title="Budget check"
              note="what you meant to spend"
              right={
                <div className="flex items-center gap-3">
                  <span className="text-[11.5px] text-faint">
                    {money(s.budgetSpent)} of {money(s.budgetTotal)}
                  </span>
                  <button
                    onClick={() => setBudgetOpen(true)}
                    className="text-[12px] text-pine hover:underline"
                  >
                    Set budgets
                  </button>
                </div>
              }
            />
            <div className="mt-4 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
              {Object.entries(book.budgets)
                .filter(([, v]) => v > 0)
                .map(([cat, cap]) => {
                  const spent = lines
                    .filter((l) => l.type === 'expense' && l.category === cat && l.date <= today)
                    .reduce((a, l) => a + l.amount, 0)
                  const pct = (spent / cap) * 100
                  const over = pct > 100
                  return (
                    <div key={cat}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[12.5px] text-ink">
                          <span
                            className="size-[7px] rounded-full"
                            style={{ background: CATEGORY_COLORS[cat] ?? '#8a8f86' }}
                          />
                          {cat}
                        </span>
                        <span className={`num text-[11.5px] ${over ? 'text-brick' : 'text-faint'}`}>
                          {money(spent)} <span className="text-faint/70">/ {money(cap)}</span>
                        </span>
                      </div>
                      <Track
                        className="mt-1.5"
                        value={pct}
                        tone={over ? 'brick' : pct > 85 ? 'ochre' : 'pine'}
                      />
                    </div>
                  )
                })}
            </div>
          </section>
        </div>

        {/* right column */}
        <div className="flex flex-col gap-9">
          <section className="panel-forest rounded-[3px] bg-forest px-5 py-5 text-forest-ink">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[19px] font-medium">Twelve months out</h2>
              <button onClick={onGoAhead} className="focusable text-[11.5px] text-forest-ink/70 hover:text-forest-ink">
                Open forecast
              </button>
            </div>
            <p className="mt-1 text-[12px] text-forest-ink/65">
              If income and costs hold, cash reaches{' '}
              <span className="num text-forest-ink">
                {money(balance + forecastTotal(book, month))}
              </span>{' '}
              next {monthLabel(month, { short: true }).split(' ')[0]}.
            </p>
            <div className="mt-3">
              <BalanceChart
                tone="dark"
                height={132}
                showAxis={false}
                rows={forecastRows(book, month)}
              />
            </div>
            <div className="mt-3 flex justify-between border-t border-forest-rule pt-2.5 text-[11px] text-forest-ink/65">
              <span className="num">{monthLabel(month, { short: true })}</span>
              <span className="num">{monthLabel(addMonthsLabel(month, 12), { short: true })}</span>
            </div>
          </section>

          <section>
            <SectionHead title="Goals in motion" right={
              <button onClick={onGoGoals} className="text-[12px] text-pine hover:underline">All goals</button>
            } />
            <ul className="mt-1 flex flex-col">
              {activeGoals.map((g) => {
                const st = goalStatus(g)
                return (
                  <li key={g.id} className="border-b border-hair/70 py-3.5 last:border-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13.5px] text-ink">{g.name}</span>
                      <span className="num text-[12.5px] text-ink">{money(g.saved)}</span>
                    </div>
                    <Track className="mt-2" value={st.percent} tone={st.complete ? 'moss' : st.onTrack ? 'pine' : 'ochre'} />
                    <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-faint">
                      <span>{Math.round(st.percent)}% of {money(g.target)}</span>
                      <span>
                        {st.complete
                          ? 'funded'
                          : `${money(st.needed)}/mo to hit ${monthLabel(g.targetDate, { short: true })}`}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="max-sm:hidden">
            <SectionHead title="Six months of planning" note="net movement" />
            <div className="mt-3 flex flex-col">
              {forecastRows(book, month).slice(0, 6).map((r) => (
                <div key={r.month} className="ledger-row flex items-baseline gap-3 border-b border-hair/60 py-2">
                  <span className="w-[64px] shrink-0 text-[12px] text-ink-soft">
                    {monthLabel(r.month, { short: true })}
                  </span>
                  <MiniSpark rows={[...Array(4)].map((_, i) => r)} className="hidden h-4 w-10 text-faint" />
                  <span className={`num ml-auto text-[12.5px] ${r.net >= 0 ? 'text-pine' : 'text-brick'}`}>
                    {money(r.net, { sign: true })}
                  </span>
                  <span className="num w-[74px] shrink-0 text-right text-[12px] text-faint">
                    {compactMoney(r.endBalance)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <BudgetDialog
        open={budgetOpen}
        onOpenChange={setBudgetOpen}
        budgets={book.budgets}
        onSave={onBudgets}
      />
    </div>
  )
}

function Cell({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: string
  note?: string
  tone?: 'pine' | 'brick'
}) {
  return (
    <div>
      <div className="label text-[11.5px] text-faint">{label}</div>
      <div
        className={`num mt-1 text-[19px] leading-none font-medium ${
          tone === 'pine' ? 'text-pine' : tone === 'brick' ? 'text-brick' : 'text-ink'
        }`}
      >
        {value}
      </div>
      {note && <div className="label mt-1 flex items-center text-[11px] text-faint">{note}</div>}
    </div>
  )
}

function monthKey(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function addMonthsLabel(month: string, delta: number) {
  return monthKey(month, delta)
}

export function forecastRows(book: Book, month: string) {
  const rows = []
  let bal = currentBalance(book)
  for (let i = 0; i < 12; i++) {
    const m = monthKey(month, i)
    const s = summaryFor(book, m, book.incomeFlex)
    bal += s.net
    rows.push({ ...s, endBalance: bal })
  }
  return rows
}

function forecastTotal(book: Book, month: string) {
  const rows = forecastRows(book, month)
  return rows[rows.length - 1].endBalance - currentBalance(book)
}

