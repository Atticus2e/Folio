import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarClock, Plus, Trash2 } from 'lucide-react'
import {
  compactMoney,
  currentBalance,
  frequencyLabel,
  money,
  monthLabel,
  monthsActive,
  projection,
  summaryFor,
  todayISO,
} from '@/lib/finance'
import type { Book, Recurring } from '@/lib/types'
import {
  BUSINESS_EXPENSE_CATEGORIES,
  BUSINESS_INCOME_CATEGORIES,
  isDrawing,
} from '@/lib/business'
import { BalanceChart, Track } from '@/components/charts'
import { currencyCode } from '@/lib/format'
import { SectionHead, Field, Input, Select, Segmented } from '@/components/ui/field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export function AheadView({
  book,
  business = false,
  onFlex,
  onSaveRecurring,
  onRemoveRecurring,
}: {
  book: Book
  business?: boolean
  onFlex: (v: number) => void
  onSaveRecurring: (r: Recurring) => void
  onRemoveRecurring: (id: string) => void
}) {
  const [range, setRange] = useState<'12' | '24'>('12')
  const [editing, setEditing] = useState<Recurring | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [showRules, setShowRules] = useState<'all' | 'income' | 'expense'>('all')

  const rows = projection(book, Number(range), book.incomeFlex)
  const opening = currentBalance(book)
  const end = rows[rows.length - 1]?.endBalance ?? opening
  const lowest = rows.reduce((min, r) => (r.endBalance < min.endBalance ? r : min), rows[0])
  const totalIn = rows.reduce((a, r) => a + r.income, 0)
  const totalOut = rows.reduce((a, r) => a + r.spent + r.upcoming, 0)
  const totalSaved = rows.reduce((a, r) => a + r.savings, 0)


  const rules = book.recurring.filter((r) => showRules === 'all' || r.type === showRules)
  // "Skip this month" acts on the current month; other months are reachable by
  // moving the forecast range later.
  const skipTarget = todayISO().slice(0, 7)
  const monthlyFixedIn = book.recurring
    .filter((r) => r.active && r.type === 'income' && r.frequency === 'monthly')
    .reduce((a, r) => a + r.amount, 0)
  const monthlyFixedOut = book.recurring
    .filter((r) => r.active && r.type === 'expense' && r.frequency === 'monthly')
    .reduce((a, r) => a + r.amount, 0)

  return (
    <div className="mx-auto max-w-[1220px] px-4 pb-12 sm:px-8 sm:pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hair py-6">
        <div>
          <h2 className="font-display text-[30px] leading-none font-medium tracking-[-0.02em]">The year ahead</h2>
          <p className="mt-1.5 max-w-[60ch] text-[12.5px] text-ink-soft">
            A projection built from every recurring rule, booked line and goal contribution — not a
            guess. Move the income slider to test a different year.
          </p>
        </div>
        <Segmented
          label="Projection range"
          value={range}
          onChange={setRange}
          options={[
            { value: '12', label: '12 months' },
            { value: '24', label: '24 months' },
          ]}
        />
      </div>

      <section className="grid gap-8 border-b border-hair py-7 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="flex flex-wrap items-end gap-x-3">
            <span className="hero-figure-sm font-display leading-none font-medium tracking-[-0.03em]">
              {money(end)}
            </span>
            <span className="mb-1.5 text-[12.5px] text-faint">
              projected balance in {monthLabel(rows[rows.length - 1]?.month ?? todayISO().slice(0, 7))}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-ink-soft">
            <span className={`num flex items-center gap-1 ${end >= opening ? 'text-pine' : 'text-brick'}`}>
              {end >= opening ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {money(end - opening, { sign: true })} over {range} months
            </span>
            <span className="text-faint">
              Lowest point <span className="num text-ink-soft">{money(lowest.endBalance)}</span> in{' '}
              {monthLabel(lowest.month, { short: true })}
            </span>
          </div>
          <div className="mt-4">
            <BalanceChart rows={rows} height={200} />
          </div>
        </div>

        <div className="panel rounded-[3px] border border-hair bg-card p-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[12px] font-medium text-ink">Test the income</h3>
            <span className="num text-[12px] text-pine">
              {book.incomeFlex > 0 ? '+' : ''}
              {book.incomeFlex}%
            </span>
          </div>
          <input
            type="range"
            min={-30}
            max={30}
            step={1}
            value={book.incomeFlex}
            onChange={(e) => onFlex(Number(e.target.value))}
            aria-label="Income adjustment percent"
            className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-paper-deep accent-pine"
          />
          <div className="mt-1 flex justify-between text-[10.5px] text-faint">
            <span>−30%</span>
            <span>as planned</span>
            <span>+30%</span>
          </div>
          <div className="mt-4 border-t border-hair pt-3">
            <div className="grid grid-cols-2 gap-3">
              <SmallStat label="Money in" value={money(totalIn)} />
              <SmallStat label="Money out" value={money(totalOut)} />
              <SmallStat label="To goals" value={money(totalSaved)} />
              <SmallStat
                label="Net"
                value={money(totalIn - totalOut, { sign: true })}
                tone={totalIn - totalOut >= 0 ? 'pine' : 'brick'}
              />
            </div>
          </div>
          {book.incomeFlex !== 0 && (
            <p className="mt-3 text-[11.5px] text-faint">
              Every recurring income line {book.incomeFlex > 0 ? 'raised' : 'cut'} by {Math.abs(book.incomeFlex)}%
            </p>
          )}
        </div>
      </section>

      <section className="py-7">
        <SectionHead
          title="Month by month"
          note={`${rows.length} months, from ${monthLabel(rows[0]?.month ?? '')}`}
          right={<span className="text-[11.5px] text-faint max-sm:hidden">share of income saved</span>}
        />
        <div className="mt-3">
          <div className="grid grid-cols-[64px_1fr_88px_88px_88px_92px] items-center gap-2 border-b border-ink/20 pb-1.5 text-[10.5px] tracking-[0.02em] text-faint uppercase max-lg:hidden">
            <span>Month</span>
            <span>Saved</span>
            <span className="text-right">In</span>
            <span className="text-right">Out</span>
            <span className="text-right">Savings</span>
            <span className="text-right">Balance</span>
          </div>
          {rows.map((r) => {
            const ratio = r.income > 0 ? r.net / r.income : 0
            const scale = Math.max(...rows.map((x) => (x.income > 0 ? Math.abs(x.net / x.income) : 0)), 0.35)
            return (
              <div
                key={r.month}
                className="ledger-row grid grid-cols-[64px_1fr_88px] items-center gap-2 border-b border-hair/60 py-2 sm:grid-cols-[68px_1fr_88px_88px_88px_92px]"
              >
                <span className="text-[12.5px] text-ink">{monthLabel(r.month, { short: true })}</span>
                <div className="flex max-w-[260px] items-center gap-1.5">
                  <div className="flex h-3 w-1/2 items-center justify-end">
                    {r.net < 0 && (
                      <span
                        className="h-[6px] rounded-[1px] bg-brick/75"
                        style={{ width: `${(Math.abs(ratio) / scale) * 100}%` }}
                        title={`${money(r.net, { sign: true })} net`}
                      />
                    )}
                  </div>
                  <span className="h-3 w-px shrink-0 bg-ink/20" />
                  <div className="flex h-3 w-1/2 items-center">
                    {r.net >= 0 && (
                      <span
                        className="h-[6px] rounded-[1px] bg-pine/70"
                        style={{ width: `${(ratio / scale) * 100}%` }}
                        title={`${money(r.net, { sign: true })} net`}
                      />
                    )}
                  </div>
                </div>
                <span className="num hidden text-right text-[12px] text-pine sm:block">{compactMoney(r.income)}</span>
                <span className="num hidden text-right text-[12px] text-ink-soft sm:block">
                  {compactMoney(r.spent + r.upcoming)}
                </span>
                <span className="num hidden text-right text-[12px] text-faint sm:block">{compactMoney(r.savings)}</span>
                <span className={`num text-right text-[12.5px] ${r.endBalance < 0 ? 'text-brick' : 'text-ink'}`}>
                  {money(r.endBalance)}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="grid gap-8 border-t border-hair py-7 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <SectionHead
            title="Recurring rules"
            note={`${money(monthlyFixedIn)} in, ${money(monthlyFixedOut)} out each month`}
            right={
              <div className="flex items-center gap-2">
                <Segmented
                  label="Filter rules"
                  value={showRules}
                  onChange={setShowRules}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'income', label: 'In' },
                    { value: 'expense', label: 'Out' },
                  ]}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null)
                    setDialogOpen(true)
                  }}
                  aria-label="New rule"
                  className="h-7 gap-1 rounded-[3px] bg-pine px-2 text-[11.5px] text-primary-foreground hover:bg-pine-soft max-sm:w-7 max-sm:justify-center max-sm:px-0"
                >
                  <Plus className="size-3.5" />
                  <span className="max-sm:hidden">New rule</span>
                </Button>
              </div>
            }
          />
          <ul className="mt-1">
            {rules.map((r) => (
              <li key={r.id} className="ledger-row flex items-center gap-3 border-b border-hair/70 py-2.5">
                <span className={`size-[6px] shrink-0 rounded-full ${r.type === 'income' ? 'bg-pine' : 'bg-ochre'}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-ink">{r.label}</p>
                  <p className="text-[11px] text-faint">
                    {r.category} · day {r.day} · {frequencyLabel[r.frequency]} · from{' '}
                    {monthLabel(r.startMonth, { short: true })}
                  </p>
                </div>
                <span className={`num shrink-0 text-[12.5px] ${r.type === 'income' ? 'text-pine' : 'text-ink'}`}>
                  {r.type === 'income' ? '+' : '−'}
                  {money(r.amount)}
                </span>
                {skipTarget && r.active && monthsActive(r, skipTarget) && (
                  <button
                    type="button"
                    onClick={() => {
                      const skipped = new Set(r.skipped ?? [])
                      if (skipped.has(skipTarget)) skipped.delete(skipTarget)
                      else skipped.add(skipTarget)
                      onSaveRecurring({ ...r, skipped: [...skipped] })
                    }}
                    aria-pressed={r.skipped?.includes(skipTarget) ?? false}
                    title={
                      r.skipped?.includes(skipTarget)
                        ? `Count this rule again in ${monthLabel(skipTarget)}`
                        : `Leave this rule out of ${monthLabel(skipTarget)}`
                    }
                    className={`focusable shrink-0 rounded-[2px] px-1.5 py-1 text-[11px] ${
                      r.skipped?.includes(skipTarget)
                        ? 'bg-paper-deep text-ink'
                        : 'text-faint hover:bg-paper-deep hover:text-ink'
                    }`}
                  >
                    {r.skipped?.includes(skipTarget) ? 'Skipped' : 'Skip'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(r)
                    setDialogOpen(true)
                  }}
                  className="focusable shrink-0 rounded-[2px] px-1.5 py-1 text-[11px] text-faint hover:bg-paper-deep hover:text-ink"
                >
                  Edit
                </button>
              </li>
            ))}
          </ul>
          {rules.length === 0 && (
            <p className="py-6 text-[13px] text-muted-foreground">
              No rules of that kind yet.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div className="rounded-[3px] bg-paper-deep/70 px-4 py-4">
            <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
              <CalendarClock className="size-4 text-pine" /> Read this forecast
            </div>
            <p className="mt-2 text-[12px] text-ink-soft">
              {rows.some((r) => r.endBalance < 0)
                ? `Cash dips below zero around ${monthLabel(rows.find((r) => r.endBalance < 0)!.month)}.`
                : `Cash stays above ${money(lowest.endBalance)}; ${monthLabel(lowest.month)} is tightest.`}
            </p>
          </div>
          <div>
            <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-faint uppercase">Fixed vs flexible</h3>
            <div className="mt-2.5">
              <div className="flex justify-between text-[11.5px]">
                <span className="text-ink-soft">Committed each month</span>
                <span className="num text-ink">{money(monthlyFixedOut)}</span>
              </div>
              <Track
                className="mt-1.5"
                value={(monthlyFixedOut / Math.max(1, monthlyFixedIn)) * 100}
                tone={monthlyFixedOut / Math.max(1, monthlyFixedIn) > 0.75 ? 'brick' : 'pine'}
              />
              <p className="mt-1.5 text-[11px] text-faint">
                {Math.round((monthlyFixedOut / Math.max(1, monthlyFixedIn)) * 100)}% of recurring income is already promised.
              </p>
            </div>
          </div>
        </div>
      </section>

      <RecurringDialog
        business={business}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        book={book}
        onSave={(r) => {
          onSaveRecurring(r)
          setDialogOpen(false)
        }}
        onDelete={(id) => {
          onRemoveRecurring(id)
          setDialogOpen(false)
        }}
      />
    </div>
  )
}

function SmallStat({ label, value, tone }: { label: string; value: string; tone?: 'pine' | 'brick' }) {
  return (
    <div>
      <div className="text-[10.5px] text-faint">{label}</div>
      <div className={`num mt-0.5 text-[13px] ${tone === 'pine' ? 'text-pine' : tone === 'brick' ? 'text-brick' : 'text-ink'}`}>
        {value}
      </div>
    </div>
  )
}

function RecurringDialog({
  open,
  onOpenChange,
  initial,
  book,
  business,
  onSave,
  onDelete,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initial: Recurring | null
  book: Book
  business: boolean
  onSave: (r: Recurring) => void
  onDelete: (id: string) => void
}) {
  const [seed, setSeed] = useState('')
  const key = `${initial?.id ?? 'new'}-${open}`
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<'income' | 'expense'>('expense')
  const [frequency, setFrequency] = useState<'monthly' | 'quarterly' | 'annual'>('monthly')
  const [day, setDay] = useState('1')
  const [category, setCategory] = useState('Housing')
  const [cogs, setCogs] = useState('')
  const [error, setError] = useState('')

  if (seed !== key) {
    setSeed(key)
    setLabel(initial?.label ?? '')
    setAmount(initial ? String(initial.amount) : '')
    setType(initial?.type ?? 'expense')
    setFrequency(initial?.frequency ?? 'monthly')
    setDay(String(initial?.day ?? 1))
    setCategory(initial?.category ?? (business ? 'Rent & premises' : 'Housing'))
    setCogs(initial?.cogs ? String(initial.cogs) : '')
    setError('')
  }

  function save() {
    const value = Number(amount)
    if (!label.trim()) return setError('Name the rule so it reads clearly in the ledger.')
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount greater than zero.')
    const d = Number(day)
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError('Use a day between 1 and 31.')
    const direct = Number(cogs)
    if (business && type === 'income' && cogs.trim()) {
      if (!Number.isFinite(direct) || direct < 0) return setError('Cost of sales must be zero or more.')
      if (direct > value) return setError('Cost of sales is higher than the revenue on this rule.')
    }
    onSave({
      id: initial?.id ?? Math.random().toString(36).slice(2, 10),
      label: label.trim(),
      category,
      amount: Math.round(value * 100) / 100,
      type,
      frequency,
      day: d,
      startMonth: initial?.startMonth ?? todayISO().slice(0, 7),
      active: true,
      ...(business && type === 'income' && cogs.trim()
        ? { cogs: Math.round(direct * 100) / 100 }
        : {}),
    })
  }

  const cats = business
    ? type === 'income'
      ? BUSINESS_INCOME_CATEGORIES
      : BUSINESS_EXPENSE_CATEGORIES
    : type === 'income'
      ? ['Salary', 'Freelance', 'Interest', 'Gift', 'Other income']
      : ['Housing', 'Groceries', 'Transport', 'Utilities', 'Health', 'Dining', 'Subscriptions', 'Home', 'Family', 'Travel', 'Other']

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="panel-dialog max-w-[470px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
        <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
          <DialogTitle className="font-display text-[21px] font-medium">
            {initial ? 'Edit recurring rule' : 'New recurring rule'}
          </DialogTitle>
          <DialogDescription>Rules repeat automatically in every projection.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5 px-5 py-4">
          <Segmented
            label="Rule type"
            value={type}
            onChange={(v) => {
              setType(v)
              setCategory(
                business
                  ? v === 'income'
                    ? BUSINESS_INCOME_CATEGORIES[0]
                    : BUSINESS_EXPENSE_CATEGORIES[0]
                  : v === 'income'
                    ? 'Salary'
                    : 'Housing',
              )
              setCogs('')
            }}
            options={[
              { value: 'expense', label: business ? 'Cost' : 'Money out' },
              { value: 'income', label: business ? 'Revenue' : 'Money in' },
            ]}
          />
          <Field label="Name" htmlFor="rule-label">
            <Input id="rule-label" autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Rent" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount" hint="USD" htmlFor="rule-amount">
              <Input
                id="rule-amount"
                inputMode="decimal"
                className="num"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.00"
              />
            </Field>
            <Field label="Category" htmlFor="rule-cat">
              <Select id="rule-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {cats.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Repeats" htmlFor="rule-freq">
              <Select
                id="rule-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as typeof frequency)}
              >
                <option value="monthly">Every month</option>
                <option value="quarterly">Every 3 months</option>
                <option value="annual">Once a year</option>
              </Select>
            </Field>
            <Field label="Day of month" hint="1–31" htmlFor="rule-day">
              <Input
                id="rule-day"
                inputMode="numeric"
                className="num"
                value={day}
                onChange={(e) => setDay(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
              />
            </Field>
          </div>
          {business && type === 'income' && (
            <Field label="Cost of sales each time" hint="optional" htmlFor="rule-cogs">
              <Input
                id="rule-cogs"
                inputMode="decimal"
                className="num"
                value={cogs}
                onChange={(e) => setCogs(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.00"
              />
            </Field>
          )}
          {business && type === 'expense' && (
            <p className="text-[10.5px] leading-snug text-faint">
              {isDrawing(category)
                ? 'Owner drawings are not a running cost; they come out of profit.'
                : 'Cost-of-sales categories sit above gross profit. Everything else is a running cost.'}
            </p>
          )}
          {error && <p role="alert" className="text-[12.5px] text-brick">{error}</p>}
          <p className="text-[11.5px] leading-relaxed text-faint">
            Starts {monthLabel(initial?.startMonth ?? todayISO().slice(0, 7))} and runs into every month after.
          </p>
        </div>
        <DialogFooter className="m-0 flex items-center justify-between gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
          <div>
            {initial && (
              <Button
                variant="ghost"
                className="gap-1 text-brick hover:bg-brick/10 hover:text-brick"
                onClick={() => onDelete(initial.id)}
              >
                <Trash2 className="size-3.5" /> Remove
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save} className="bg-pine text-primary-foreground hover:bg-pine-soft">
              {initial ? 'Save rule' : 'Add rule'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
