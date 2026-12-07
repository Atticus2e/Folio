import { useMemo, useState } from 'react'
import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  addMonths,
  balanceAt,
  money,
  smartMoney,
  smartSigned,
  monthLabel,
  monthLines,
  dateInMonth,
  monthOf,
  summaryFor,
  todayISO,
  type PlannedLine,
} from '@/lib/finance'
import type { Book, Entry } from '@/lib/types'
import { BUSINESS_EXPENSE_CATEGORIES, BUSINESS_INCOME_CATEGORIES } from '@/lib/business'
import { Input, Segmented, Select } from '@/components/ui/field'
import { Track } from '@/components/charts'

export function LedgerView({
  book,
  business = false,
  onEdit,
  onNew,
  onPayRecurring,
  onUnpayRecurring,
}: {
  book: Book
  business?: boolean
  onEdit: (e: Entry) => void
  onNew: (date?: string) => void
  onPayRecurring: (ruleId: string, month: string, date: string) => void
  onUnpayRecurring: (ruleId: string, month: string) => void
}) {
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all')
  const [category, setCategory] = useState('all')
  const [showRecurring, setShowRecurring] = useState(true)
  // Searching one month at a time misses the question people actually ask
  // ("when did I last pay this?"), so search can widen to every month.
  const [allMonths, setAllMonths] = useState(false)

  const s = summaryFor(book, month)
  const filtered = query.trim() !== '' || type !== 'all' || category !== 'all'

  const rows: PlannedLine[] = useMemo(() => {
    const base = allMonths
      ? book.entries
          .filter((e) => {
            const text = query.trim().toLowerCase()
            return (
              (!text || e.description.toLowerCase().includes(text)) &&
              (type === 'all' || e.type === type) &&
              (category === 'all' || e.category === category)
            )
          })
          .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
          .map((e) => ({
            key: e.id,
            date: e.date,
            label: e.description,
            category: e.category,
            amount: e.amount,
            type: e.type,
            recurring: false,
          }))
      : monthLines(book, month)
    // A bill paid from its row becomes a real entry and a payment record at
    // once; without this the month would list it twice.
    const linkedMap = new Map(
      (book.payments ?? []).filter((p) => p.month === month).map((p) => [p.entryId, p]),
    )
    const linked = new Set(linkedMap.keys())
    const filter = (r: PlannedLine) =>
      (type === 'all' || r.type === type) &&
      (category === 'all' || r.category === category) &&
      (!query.trim() || r.label.toLowerCase().includes(query.trim().toLowerCase()))
    // `monthLines` already leaves out a rule that has been paid, so nothing is
    // listed twice. The entry that recorded the payment is then relabelled as
    // that bill and marked settled, so paying does not make the line vanish.
    const visible: PlannedLine[] = base.filter((r) =>
      r.recurring ? showRecurring && filter(r) : filter(r),
    )
    for (const [entryId, payment] of linkedMap) {
      const index = visible.findIndex((r) => r.key === entryId)
      const rule = book.recurring.find((x) => x.id === payment.ruleId)
      if (index >= 0 && rule) {
        visible[index] = { ...visible[index], paid: { entryId, date: visible[index].date }, rule: rule.id }
      }
    }
    return visible
  }, [book, month, type, category, query, showRecurring, allMonths])

  const groups = useMemo(() => {
    const map = new Map<string, typeof rows>()
    for (const r of rows) {
      const key = r.date.slice(0, 7) + '·' + r.date.slice(8, 10)
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(r)
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
  }, [rows])

  const monthOptions = monthRange(book, 18)
  const categories = business
    ? [...BUSINESS_INCOME_CATEGORIES, ...BUSINESS_EXPENSE_CATEGORIES]
    : [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]
  const spentCategories = Object.keys(book.budgets).filter((c) => (book.budgets[c] ?? 0) > 0)

  return (
    <div className="mx-auto max-w-[1220px] px-4 pb-12 sm:px-8 sm:pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hair py-6">
        <div>
          <h2 className="font-display text-[30px] leading-none font-medium tracking-[-0.02em]">The ledger</h2>
          <p className="mt-1.5 text-[12.5px] text-ink-soft">
            {business ? 'Revenue, cost of sales and running costs.' : 'Every line, in order.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.income !== 0 || s.spent !== 0 ? (
            <p className="mr-1 text-[11.5px] text-faint">
              <span className="num text-pine">{smartMoney(s.income)}</span> in ·{' '}
              <span className="num text-ink">{smartMoney(s.spent + s.upcoming)}</span> out
            </p>
          ) : null}
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="w-[150px]">
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => onNew(todayISO())}
            className="focusable flex h-9 items-center gap-1.5 rounded-[3px] bg-pine px-3 text-[12px] text-primary-foreground hover:bg-pine-soft"
          >
            <Plus className="size-3.5" />
            Add today
          </button>
        </div>
      </div>

      <div className="grid gap-x-10 gap-y-8 py-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search descriptions"
                aria-label="Search the ledger"
                className="pl-8"
              />
            </div>
            <button
              type="button"
              onClick={() => setAllMonths((v) => !v)}
              aria-pressed={allMonths}
              className={`focusable flex h-9 shrink-0 items-center rounded-[3px] border px-2.5 text-[12px] transition-colors ${
                allMonths
                  ? 'border-pine/40 bg-pine/[0.07] text-pine'
                  : 'border-hair bg-card text-faint hover:text-ink'
              }`}
            >
              All months
            </button>
            <Segmented
              label="Entry type"
              value={type}
              onChange={setType}
              options={[
                { value: 'all', label: 'All' },
                { value: 'income', label: business ? 'Revenue' : 'In' },
                { value: 'expense', label: business ? 'Costs' : 'Out' },
              ]}
            />
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Category"
              className="w-[136px]"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <button
              type="button"
              onClick={() => setShowRecurring((v) => !v)}
              aria-pressed={showRecurring}
              className={`focusable flex h-9 items-center gap-1.5 rounded-[3px] border px-2.5 text-[12px] transition-colors ${
                showRecurring
                  ? 'border-pine/40 bg-pine/[0.07] text-pine'
                  : 'border-hair bg-card text-faint hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="size-3.5" />
              Recurring
            </button>
          </div>

          <div className="mt-6">
            {groups.length === 0 ? (
              <div className="rounded-[3px] border border-dashed border-hair px-5 py-10">
                {filtered ? (
                  <>
                    <p className="font-display text-[17px]">No lines match that filter.</p>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      Clear the search or the category to see everything again.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('')
                        setType('all')
                        setCategory('all')
                        setAllMonths(false)
                      }}
                      className="focusable mt-3 text-[12.5px] text-pine underline decoration-pine/30 underline-offset-4 hover:decoration-pine"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <>
                    <p className="font-display text-[17px]">
                      {allMonths ? 'Nothing written yet.' : `Nothing written in ${monthLabel(month)} yet.`}
                    </p>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      A line is one purchase, bill or payment — the book builds itself from these.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNew(dateInMonth(month, 1))}
                      className="focusable mt-3 text-[12.5px] text-pine underline decoration-pine/30 underline-offset-4 hover:decoration-pine"
                    >
                      Write the first line
                    </button>
                  </>
                )}
              </div>
            ) : (
              groups.map(([key, dayRows]) => {
                const day = key.split('·')[1]
                return (
                  <div key={key} className="mb-1">
                    <div className="flex items-baseline gap-3 border-b border-ink/20 pb-1 pt-4">
                      <span className="font-display text-[15px] text-ink">{day}</span>
                      <span className="text-[11.5px] text-faint">
                        {allMonths ? monthLabel(key.slice(0, 7)) : monthLabel(month)}
                      </span>
                    </div>
                    {dayRows.map((r) => (
                      <div key={r.key} className="flex items-stretch gap-2 border-b border-hair/60">
                      <button
                        type="button"
                        disabled={r.recurring || Boolean(r.paid)}
                        onClick={() => {
                          const entry = book.entries.find((e) => e.id === r.key)
                          if (entry) onEdit(entry)
                        }}
                        className={`focusable ledger-row flex min-w-0 flex-1 items-baseline gap-3 py-2.5 text-left ${
                          r.recurring ? 'cursor-default' : ''
                        }`}
                      >
                        <span className="w-[52px] shrink-0 truncate text-[11px] text-faint">
                          {r.category}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="truncate text-[13.5px] text-ink">{r.label}</span>
                            {r.recurring && (
                              <span className="shrink-0 rounded-[2px] border border-hair px-1 py-px text-[9.5px] tracking-wide text-faint uppercase">
                                recurring
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={`num shrink-0 text-[13px] ${
                            r.type === 'income' ? 'text-pine' : 'text-ink'
                          }`}
                        >
                          {r.type === 'income' ? '+' : '−'}
                          {smartMoney(r.amount).replace('−', '')}
                        </span>
                      </button>
                      {r.paid ? (
                        <button
                          type="button"
                          onClick={() => onUnpayRecurring(r.rule!, month)}
                          title="Paid. Click to undo the payment."
                          className="focusable shrink-0 self-center rounded-[2px] bg-pine/[0.09] px-1.5 py-0.5 text-[10.5px] text-pine hover:bg-pine/[0.15]"
                        >
                          ✓ Paid
                        </button>
                      ) : (
                        r.rule && (
                          <button
                            type="button"
                            onClick={() => onPayRecurring(r.rule!, month, r.date)}
                            title={`Record ${r.label} as paid on ${r.date}`}
                            className="focusable shrink-0 self-center rounded-[2px] border border-hair px-1.5 py-0.5 text-[10.5px] text-pine hover:border-pine/40 hover:bg-pine/[0.06]"
                          >
                            Paid
                          </button>
                        )
                      )}
                      </div>
                    ))}
                  </div>
                )
              })
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-6 lg:border-l lg:border-hair lg:pl-7">
          <div>
            <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-faint uppercase">{monthLabel(month)}</h3>
            <dl className="mt-3 flex flex-col">
              <Row label="Opening balance" value={smartMoney(balanceAt(book, addMonths(month, -1)))} muted />
              <Row label={business ? 'Revenue' : 'Money in'} value={smartMoney(s.income)} tone="pine" />
              <Row label={business ? 'Costs' : 'Money out'} value={smartMoney(s.spent + s.upcoming)} />
              {!business && <Row label="Set aside for goals" value={money(s.savings)} muted />}
              <div className="mt-1 flex items-baseline justify-between border-t border-ink/25 pt-2">
                <dt className="text-[12.5px] font-medium">Movement</dt>
                <dd className={`num text-[14px] ${s.net >= 0 ? 'text-pine' : 'text-brick'}`}>
                  {smartSigned(s.net)}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-faint uppercase">
              {business ? 'Against running-cost budgets' : 'Against plan'}
            </h3>
            <div className="mt-3 flex flex-col gap-3">
              {spentCategories.map((cat) => {
                const cap = book.budgets[cat]
                const spent =
                  book.entries
                    .filter((e) => e.type === 'expense' && e.category === cat && monthOf(e.date) === month)
                    .reduce((a, e) => a + e.amount, 0) +
                  book.recurring
                    .filter((r) => r.active && r.type === 'expense' && r.category === cat)
                    .filter((r) => {
                      const [y, m] = month.split('-').map(Number)
                      const [sy, sm] = r.startMonth.split('-').map(Number)
                      const gap = (y - sy) * 12 + (m - sm)
                      if (gap < 0) return false
                      return r.frequency === 'monthly' || (r.frequency === 'quarterly' && gap % 3 === 0) || (r.frequency === 'annual' && gap % 12 === 0)
                    })
                    .reduce((a, r) => a + r.amount, 0)
                const pct = (spent / cap) * 100
                if (spent === 0) return null
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-ink-soft">{cat}</span>
                      <span className={`num ${pct > 100 ? 'text-brick' : 'text-faint'}`}>{Math.round(pct)}%</span>
                    </div>
                    <Track className="mt-1" value={pct} tone={pct > 100 ? 'brick' : pct > 85 ? 'ochre' : 'pine'} />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="rounded-[3px] bg-paper-deep/70 px-3.5 py-3">
            <p className="text-[11.5px] leading-relaxed text-ink-soft">
              {book.entries.length} written lines and {book.recurring.length} recurring rules are
              feeding this book. Recurring rules are marked and can be changed under{' '}
              <span className="text-ink">The year ahead</span>.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value, muted, tone }: { label: string; value: string; muted?: boolean; tone?: 'pine' }) {
  return (
    <div className="flex items-baseline justify-between py-[5px]">
      <dt className={`text-[12.5px] ${muted ? 'text-faint' : 'text-ink-soft'}`}>{label}</dt>
      <dd className={`num text-[12.5px] ${tone === 'pine' ? 'text-pine' : muted ? 'text-faint' : 'text-ink'}`}>{value}</dd>
    </div>
  )
}

function monthRange(book: Book, count: number) {
  const start = book.openingMonth
  const out: string[] = []
  const now = todayISO().slice(0, 7)
  const [y, m] = now.split('-').map(Number)
  const d = new Date(y, m - 1 - 1, 1)
  const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const begin = from < start ? start : from
  const [by, bm] = begin.split('-').map(Number)
  for (let i = 0; i < count; i++) {
    const dd = new Date(by, bm - 1 + i, 1)
    out.push(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

export { monthRange }
