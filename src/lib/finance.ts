import type { Book, Entry, EntryType, Frequency, Goal, MonthSummary, Recurring, RecurringPayment } from './types'
import { money, smartMoney, smartSigned, compactMoney, currencySymbol } from './format'

export { money, smartMoney, smartSigned, compactMoney, currencySymbol }

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Groceries',
  'Transport',
  'Utilities',
  'Health',
  'Dining',
  'Subscriptions',
  'Home',
  'Family',
  'Travel',
  'Other',
]

export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Interest', 'Gift', 'Other income']

export const CATEGORY_COLORS: Record<string, string> = {
  Housing: 'var(--db-pine)',
  Groceries: 'var(--db-moss)',
  Transport: 'var(--db-slate)',
  Utilities: 'var(--db-faint)',
  Health: 'var(--db-brick)',
  Dining: 'var(--db-ochre)',
  Subscriptions: 'var(--db-pine-soft)',
  Home: 'var(--db-ochre)',
  Family: 'var(--db-moss)',
  Travel: 'var(--db-slate)',
  Other: 'var(--db-faint)',
  Salary: 'var(--db-pine)',
  Freelance: 'var(--db-pine)',
  Interest: 'var(--db-moss)',
  Gift: 'var(--db-moss)',
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function currentMonth() {
  return todayISO().slice(0, 7)
}

export function monthOf(iso: string) {
  return iso.slice(0, 7)
}

export function monthLabel(month: string, opts: { short?: boolean } = {}) {
  const [y, m] = month.split('-').map(Number)
  const name = MONTH_NAMES[m - 1] ?? ''
  if (opts.short) return `${name.slice(0, 3)} ${String(y).slice(2)}`
  return `${name} ${y}`
}

export function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function dateInMonth(month: string, day: number) {
  const max = daysInMonth(month)
  return `${month}-${pad(Math.min(Math.max(1, day), max))}`
}

export function diffMonths(from: string, to: string) {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

export function monthDaysElapsed(month: string) {
  const today = todayISO()
  if (month < today.slice(0, 7)) return daysInMonth(month)
  if (month > today.slice(0, 7)) return 0
  return Number(today.slice(8, 10))
}

export function monthStatus(month: string): 'past' | 'current' | 'future' {
  const now = currentMonth()
  if (month === now) return 'current'
  return month < now ? 'past' : 'future'
}

export function isUpcoming(entry: Pick<Entry, 'date'>) {
  return entry.date > todayISO()
}

export function uid() {
  return Math.random().toString(36).slice(2, 10)
}

/* ---------- recurring ---------- */

export function monthsActive(item: Recurring, month: string) {
  if (month < item.startMonth) return false
  const gap = diffMonths(item.startMonth, month)
  if (gap < 0) return false
  if (item.frequency === 'monthly') return true
  if (item.frequency === 'quarterly') return gap % 3 === 0
  return gap % 12 === 0
}

export function recurringAmountIn(item: Recurring, month: string, flex = 0) {
  if (!item.active || !monthsActive(item, month)) return 0
  if (item.skipped?.includes(month)) return 0
  const base = item.amount
  return item.type === 'income' ? base * (1 + flex / 100) : base
}

export function recurringDate(item: Recurring, month: string) {
  return dateInMonth(month, item.day)
}

export const frequencyLabel: Record<Frequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Yearly',
}

/* ---------- summaries ---------- */

export function savingsForMonth(book: Book, month: string) {
  return book.goals.reduce((sum, g) => sum + Math.max(0, g.monthly), 0)
}

export function summaryFor(book: Book, month: string, flex = 0): MonthSummary {
  const entries = book.entries.filter((e) => monthOf(e.date) === month)
  const today = todayISO()
  let income = 0
  let spent = 0
  let upcoming = 0

  for (const e of entries) {
    if (e.type === 'income') income += e.amount
    else if (e.date <= today || month < today.slice(0, 7)) spent += e.amount
    else upcoming += e.amount
  }

  for (const r of book.recurring) {
    const amount = recurringAmountIn(r, month, flex)
    if (!amount) continue
    // Paying a bill adds a real entry; the rule must not also count, or the
    // month would show the bill twice.
    if (paymentFor(book, r.id, month)) continue
    if (r.type === 'income') income += amount
    else if (recurringDate(r, month) <= today || month < today.slice(0, 7)) spent += amount
    else upcoming += amount
  }

  const savings = savingsForMonth(book, month)
  const net = income - spent - upcoming
  return {
    month,
    income,
    spent,
    upcoming,
    savings,
    net,
    endBalance: 0,
    budgetTotal: Object.values(book.budgets).reduce((a, b) => a + b, 0),
    budgetSpent: spentInBudgets(book, month),
  }
}

export function spentInBudgets(book: Book, month: string) {
  return book.entries
    .filter((e) => e.type === 'expense' && monthOf(e.date) === month && e.date <= todayISO())
    .filter((e) => (book.budgets[e.category] ?? 0) > 0)
    .reduce((a, e) => a + e.amount, 0)
}

export function balanceAt(book: Book, month: string) {
  // balance at the END of the given month
  let balance = book.openingBalance
  let cursor = book.openingMonth
  if (month < book.openingMonth) return book.openingBalance
  let guard = 0
  while (cursor <= month && guard < 240) {
    balance += summaryFor(book, cursor).net
    cursor = addMonths(cursor, 1)
    guard++
  }
  return balance
}

export function projection(
  book: Book,
  count: number,
  flex = 0,
  start = currentMonth(),
): MonthSummary[] {
  const rows: MonthSummary[] = []
  let balance = currentBalance(book)
  let cursor = start
  for (let i = 0; i < count; i++) {
    const summary = summaryFor(book, cursor, flex)
    balance += summary.net
    rows.push({ ...summary, endBalance: balance })
    cursor = addMonths(cursor, 1)
  }
  return rows
}

export function currentBalance(book: Book) {
  const now = currentMonth()
  if (now <= book.openingMonth) return book.openingBalance
  return balanceAt(book, addMonths(now, -1))
}

export function monthCategorySpend(book: Book, month: string) {
  const map = new Map<string, number>()
  for (const e of book.entries) {
    if (e.type !== 'expense' || monthOf(e.date) !== month) continue
    map.set(e.category, (map.get(e.category) ?? 0) + e.amount)
  }
  for (const r of book.recurring) {
    if (r.type !== 'expense' || !r.active) continue
    const amount = recurringAmountIn(r, month)
    if (!amount) continue
    map.set(r.category, (map.get(r.category) ?? 0) + amount)
  }
  return map
}

export interface PlannedLine {
  key: string
  date: string
  label: string
  category: string
  amount: number
  type: EntryType
  recurring: boolean
  /** The rule behind a recurring line, so it can be marked paid from the row. */
  rule?: string
  /** A payment already recorded for this rule this month. */
  paid?: { entryId: string; date: string }
}

/** The payment recorded for a rule in a month, if any. */
export function paymentFor(book: Book, ruleId: string, month: string): RecurringPayment | null {
  return book.payments?.find((p) => p.ruleId === ruleId && p.month === month) ?? null
}

export function monthLines(book: Book, month: string, flex = 0): PlannedLine[] {
  const lines: PlannedLine[] = book.entries
    .filter((e) => monthOf(e.date) === month)
    .map((e) => ({
      key: e.id,
      date: e.date,
      label: e.description,
      category: e.category,
      amount: e.amount,
      type: e.type,
      recurring: false,
    }))
  for (const r of book.recurring) {
    const amount = recurringAmountIn(r, month, flex)
    if (!amount) continue
    const paid = paymentFor(book, r.id, month)
    // A paid bill is not still planned; its entry already counts in the month.
    if (paid) continue
    lines.push({
      key: `r-${r.id}`,
      date: recurringDate(r, month),
      label: r.label,
      category: r.category,
      amount,
      type: r.type,
      recurring: true,
      rule: r.id,
    })
  }
  return lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export function goalStatus(goal: Goal) {
  const remaining = Math.max(0, goal.target - goal.saved)
  const now = currentMonth()
  const monthsLeft = Math.max(1, diffMonths(now, goal.targetDate))
  // contributions start next month, so there is one more payment than months between now and the date
  const needed = remaining / (monthsLeft + 1)
  const complete = remaining <= 0
  const projectedMonths = goal.monthly > 0 ? Math.ceil(remaining / goal.monthly) : Infinity
  const projectedDate = Number.isFinite(projectedMonths) ? addMonths(now, projectedMonths) : null
  return {
    remaining,
    monthsLeft,
    needed,
    complete,
    projectedMonths,
    projectedDate,
    onTrack: !complete && goal.monthly >= needed - 0.5,
    percent: goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0,
    gap: Math.max(0, needed - goal.monthly),
  }
}

/* ---------- a new book ---------- */

/**
 * A brand-new account starts with nothing in it.
 *
 * Seeding sample figures into every account was confusing: a real ledger opened
 * showing somebody else's groceries. Samples are still available, but only when
 * asked for, from Settings.
 */
export function emptyBook(): Book {
  return {
    version: 1,
    openingMonth: currentMonth(),
    openingBalance: 0,
    entries: [],
    budgets: {},
    recurring: [],
    goals: [],
    incomeFlex: 0,
  }
}

/**
 * True when the lines are still the untouched sample figures.
 *
 * Dates are ignored because the samples are built relative to today; only the
 * descriptions, amounts, categories and types are compared, as a multiset.
 * This is used for a hint, never to delete anything on its own.
 */
export function looksLikeSampleBook(book: Book): boolean {
  if (book.entries.length === 0) return false
  const fingerprint = (b: Book) =>
    b.entries
      .map((e) => `${e.type}|${e.category}|${e.amount.toFixed(2)}|${e.description}`)
      .sort()
      .join('\n')
  const mine = fingerprint(book)
  return mine === fingerprint(seedBook()) || mine === fingerprint(seedBusinessBook())
}

/* ---------- sample books ---------- */

export function seedBook(): Book {
  const now = currentMonth()
  const m0 = addMonths(now, -2)
  const m1 = addMonths(now, -1)
  const entries: Entry[] = []

  const mk = (
    month: string,
    day: number,
    description: string,
    category: string,
    amount: number,
    type: EntryType = 'expense',
  ) => {
    entries.push({
      id: uid(),
      date: dateInMonth(month, day),
      description,
      category,
      amount,
      type,
    })
  }

  // a fully lived-in previous month and a lighter month before it
  const groceries = [
    ['Corner market', 92.4, 4],
    ['Weekly shop', 138.6, 9],
    ['Corner market', 74.1, 16],
    ['Weekly shop', 122.3, 23],
  ] as const
  for (const [name, amount, day] of groceries) {
    mk(m1, day, name, 'Groceries', amount)
    mk(m0, day, name, 'Groceries', amount * 0.94)
  }
  mk(m1, 6, 'Dinner with Sam', 'Dining', 68)
  mk(m1, 19, 'Pizza night', 'Dining', 41.5)
  mk(m0, 14, 'Saturday lunch', 'Dining', 52)
  mk(m1, 8, 'Monthly rail pass', 'Transport', 96)
  mk(m0, 8, 'Monthly rail pass', 'Transport', 96)
  mk(m1, 11, 'Pharmacy', 'Health', 32)
  mk(m0, 21, 'Dentist visit', 'Health', 110)
  mk(m1, 17, 'Desk lamp', 'Home', 64)
  mk(m0, 2, 'Hardware store', 'Home', 38.2)
  mk(m1, 22, 'Birthday gift', 'Family', 85)
  mk(m0, 26, 'Weekend cabin', 'Travel', 340)

  // current month, booked so far
  mk(now, 1, 'Corner market', 'Groceries', 88.15)
  mk(now, 1, 'Pharmacy', 'Health', 24.6)
  mk(now, 2, 'Bus card top-up', 'Transport', 40)
  mk(now, 2, 'Lunch with Priya', 'Dining', 36.5)

  // current month, still to come
  mk(now, 12, 'Weekly shop', 'Groceries', 130)
  mk(now, 14, 'Winter coats', 'Family', 185)
  mk(now, 18, 'Weekly shop', 'Groceries', 125)
  mk(now, 22, 'Train tickets', 'Travel', 148)
  mk(now, 19, 'Invoice #143 — Studio Alder', 'Freelance', 1250, 'income')

  const recurring: Recurring[] = [
    {
      id: uid(),
      label: 'Salary — M. Okafor',
      category: 'Salary',
      amount: 4200,
      type: 'income',
      frequency: 'monthly',
      day: 1,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Retainer — Field Notes',
      category: 'Freelance',
      amount: 900,
      type: 'income',
      frequency: 'monthly',
      day: 25,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Rent',
      category: 'Housing',
      amount: 1750,
      type: 'expense',
      frequency: 'monthly',
      day: 1,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Electricity & gas',
      category: 'Utilities',
      amount: 186,
      type: 'expense',
      frequency: 'monthly',
      day: 12,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Phone plan',
      category: 'Utilities',
      amount: 58,
      type: 'expense',
      frequency: 'monthly',
      day: 18,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Health insurance',
      category: 'Health',
      amount: 142,
      type: 'expense',
      frequency: 'monthly',
      day: 28,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Streaming bundle',
      category: 'Subscriptions',
      amount: 34,
      type: 'expense',
      frequency: 'monthly',
      day: 20,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Gym',
      category: 'Health',
      amount: 45,
      type: 'expense',
      frequency: 'monthly',
      day: 5,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Car insurance',
      category: 'Transport',
      amount: 690,
      type: 'expense',
      frequency: 'annual',
      day: 9,
      startMonth: addMonths(now, 2),
      active: true,
    },
  ]

  const goals: Goal[] = [
    {
      id: uid(),
      name: 'Emergency fund',
      target: 12000,
      saved: 7350,
      monthly: 400,
      targetDate: addMonths(now, 11),
      kind: 'Safety',
    },
    {
      id: uid(),
      name: 'Japan, next spring',
      target: 4800,
      saved: 2130,
      monthly: 250,
      targetDate: addMonths(now, 5),
      kind: 'Travel',
    },
    {
      id: uid(),
      name: 'New laptop',
      target: 2400,
      saved: 960,
      monthly: 120,
      targetDate: addMonths(now, 8),
      kind: 'Work',
    },
  ]

  return {
    version: 1,
    openingMonth: m0,
    openingBalance: 5400,
    entries,
    budgets: {
      Housing: 1800,
      Groceries: 580,
      Transport: 220,
      Utilities: 300,
      Health: 260,
      Dining: 220,
      Subscriptions: 60,
      Home: 120,
      Family: 200,
      Travel: 250,
    },
    recurring,
    goals,
    incomeFlex: 0,
  }
}

/**
 * A starter book for a new business. Revenue and cost of sales are separate so
 * gross profit and margin are meaningful from the first month.
 */
export function seedBusinessBook(): Book {
  const now = currentMonth()
  const m0 = addMonths(now, -2)
  const m1 = addMonths(now, -1)
  const entries: Entry[] = []

  const mk = (
    month: string,
    day: number,
    description: string,
    category: string,
    amount: number,
    type: EntryType = 'expense',
    cogs?: number,
  ) => {
    entries.push({
      id: uid(),
      date: dateInMonth(month, day),
      description,
      category,
      amount,
      type,
      ...(cogs !== undefined ? { cogs } : {}),
    })
  }

  // past months: two invoices and their direct costs
  for (const [month, scale] of [
    [m0, 0.86],
    [m1, 1],
  ] as const) {
    mk(month, 6, 'Invoice 1042 — Alder & Co', 'Client work', Math.round(6400 * scale), 'income', Math.round(1450 * scale))
    mk(month, 20, 'Invoice 1043 — Northline', 'Client work', Math.round(3800 * scale), 'income', Math.round(760 * scale))
    mk(month, 24, 'Shop sales', 'Product sales', Math.round(2150 * scale), 'income', Math.round(980 * scale))
  }

  // current month
  mk(now, 6, 'Invoice 1044 — Alder & Co', 'Client work', 6400, 'income', 1450)
  mk(now, 20, 'Invoice 1045 — Northline', 'Client work', 3800, 'income', 760)
  mk(now, 23, 'Shop sales', 'Product sales', 1980, 'income', 880)

  const recurring: Recurring[] = [
    {
      id: uid(),
      label: 'Retainer — Field Notes',
      category: 'Client work',
      amount: 2200,
      type: 'income',
      frequency: 'monthly',
      day: 1,
      startMonth: m0,
      active: true,
      cogs: 420,
    },
    {
      id: uid(),
      label: 'Studio rent',
      category: 'Rent & premises',
      amount: 1850,
      type: 'expense',
      frequency: 'monthly',
      day: 1,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Studio software',
      category: 'Software',
      amount: 240,
      type: 'expense',
      frequency: 'monthly',
      day: 3,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Freelance designer',
      category: 'Freelancers',
      amount: 900,
      type: 'expense',
      frequency: 'monthly',
      day: 15,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Insurance',
      category: 'Insurance',
      amount: 480,
      type: 'expense',
      frequency: 'quarterly',
      day: 9,
      startMonth: m0,
      active: true,
    },
    {
      id: uid(),
      label: 'Owner draw',
      category: 'Owner drawings',
      amount: 3200,
      type: 'expense',
      frequency: 'monthly',
      day: 28,
      startMonth: m0,
      active: true,
    },
  ]

  return {
    version: 1,
    openingMonth: m0,
    openingBalance: 14200,
    entries,
    budgets: {
      'Rent & premises': 1850,
      Software: 240,
      Marketing: 600,
      'Professional fees': 300,
      Wages: 0,
    },
    recurring,
    goals: [],
    incomeFlex: 0,
  }
}
