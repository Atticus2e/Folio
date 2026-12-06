import type { Book, Entry, MonthSummary, Recurring } from './types'
import { monthOf, recurringAmountIn, summaryFor, todayISO, monthLines } from './finance'

/**
 * Business figures, kept separate from the household helpers.
 *
 * Profit and loss for a month:
 *   revenue      money invoiced or received from trading
 *   costOfSales  direct cost of that revenue (stock, contractors, delivery)
 *   grossProfit  revenue − costOfSales
 *   expenses     running costs (rent, software, wages, marketing)
 *   netProfit    grossProfit − expenses
 *
 * Owner drawings are not an expense, so they are excluded from expenses and
 * shown separately as a draw against profit.
 */

export const REVENUE_CATEGORIES = [
  'Client work',
  'Product sales',
  'Subscriptions',
  'Commission',
  'Other revenue',
]

export const COST_OF_SALES_CATEGORIES = [
  'Materials & stock',
  'Contractors',
  'Freelancers',
  'Payment fees',
  'Shipping',
  'Other cost of sales',
]

export const OVERHEAD_CATEGORIES = [
  'Wages',
  'Rent & premises',
  'Software',
  'Marketing',
  'Travel',
  'Professional fees',
  'Bank & finance',
  'Equipment',
  'Insurance',
  'Other overhead',
]

export const DRAWING_CATEGORIES = ['Owner drawings']

export const BUSINESS_EXPENSE_CATEGORIES = [
  ...COST_OF_SALES_CATEGORIES,
  ...OVERHEAD_CATEGORIES,
  ...DRAWING_CATEGORIES,
]

export const BUSINESS_INCOME_CATEGORIES = REVENUE_CATEGORIES

/** Cost of sales lines are entered as expenses in a chosen category. */
export function isCostOfSale(category: string) {
  return COST_OF_SALES_CATEGORIES.includes(category)
}

export function isDrawing(category: string) {
  return DRAWING_CATEGORIES.includes(category)
}

export interface Pnl {
  month: string
  revenue: number
  costOfSales: number
  grossProfit: number
  expenses: number
  netProfit: number
  drawings: number
  /** Net profit as a percentage of revenue. 0 when there is no revenue. */
  netMargin: number
  grossMargin: number
  /** Money actually received this month, including any not yet earned. */
  cashIn: number
}

function cogsForEntry(entry: Entry) {
  const direct = Math.max(0, entry.cogs ?? 0)
  if (direct > 0) return direct
  return 0
}

export function pnlFor(book: Book, month: string, flex = 0): Pnl {
  const today = todayISO()
  const entries = book.entries.filter((e) => monthOf(e.date) === month)

  let revenue = 0
  let costOfSales = 0
  let overheads = 0
  let drawings = 0

  for (const e of entries) {
    if (e.type === 'income') {
      revenue += e.amount
      costOfSales += cogsForEntry(e)
      continue
    }
    if (isDrawing(e.category)) drawings += e.amount
    else if (isCostOfSale(e.category)) costOfSales += e.amount
    else overheads += e.amount
  }

  for (const r of book.recurring) {
    const amount = recurringAmountIn(r, month, flex)
    if (!amount) continue
    if (r.type === 'income') {
      revenue += amount
      costOfSales += Math.max(0, r.cogs ?? 0)
      continue
    }
    if (isDrawing(r.category)) drawings += amount
    else if (isCostOfSale(r.category)) costOfSales += amount
    else overheads += amount
  }

  const grossProfit = revenue - costOfSales
  const netProfit = grossProfit - overheads
  const summary = summaryFor(book, month, flex)
  const cashIn = entries
    .filter((e) => e.type === 'income' && e.date <= today)
    .reduce((a, e) => a + e.amount, 0)

  return {
    month,
    revenue,
    costOfSales,
    grossProfit,
    expenses: overheads,
    netProfit,
    drawings,
    grossMargin: revenue > 0 ? (grossProfit / revenue) * 100 : 0,
    netMargin: revenue > 0 ? (netProfit / revenue) * 100 : 0,
    cashIn: cashIn + (summary.income > revenue ? summary.income - revenue : 0),
  }
}

export interface BusinessRunway {
  /** Last month with any figures. */
  months: Pnl[]
  revenue: number
  costOfSales: number
  grossProfit: number
  expenses: number
  netProfit: number
  grossMargin: number
  netMargin: number
  /** Best month by net profit. */
  best: Pnl | null
  /** Rolling profit trend, oldest first. */
  trend: 'up' | 'down' | 'flat'
}

export function businessRolling(book: Book, count = 6, end = todayISO().slice(0, 7)): BusinessRunway {
  const months: Pnl[] = []
  const [y, m] = end.split('-').map(Number)
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    months.push(pnlFor(book, key))
  }
  const revenue = months.reduce((a, p) => a + p.revenue, 0)
  const costOfSales = months.reduce((a, p) => a + p.costOfSales, 0)
  const expenses = months.reduce((a, p) => a + p.expenses, 0)
  const grossProfit = revenue - costOfSales
  const netProfit = grossProfit - expenses
  const best = months.reduce<Pnl | null>((a, p) => (!a || p.netProfit > a.netProfit ? p : a), null)

  const recent = months.slice(-3).map((p) => p.netProfit)
  const earlier = months.slice(0, 3).map((p) => p.netProfit)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const delta = avg(recent) - avg(earlier)
  const trend = delta > Math.max(50, Math.abs(avg(earlier)) * 0.05) ? 'up' : delta < -Math.max(50, Math.abs(avg(earlier)) * 0.05) ? 'down' : 'flat'

  return {
    months,
    revenue,
    costOfSales,
    grossProfit,
    expenses,
    netProfit,
    grossMargin: revenue > 0 ? (grossProfit / revenue) * 100 : 0,
    netMargin: revenue > 0 ? (netProfit / revenue) * 100 : 0,
    best,
    trend,
  }
}

/** Margin per revenue source, for the "where the margin comes from" list. */
export function marginByCategory(book: Book, month: string) {
  const rows = new Map<string, { revenue: number; cogs: number }>()
  const add = (category: string, revenue: number, cogs: number) => {
    const row = rows.get(category) ?? { revenue: 0, cogs: 0 }
    row.revenue += revenue
    row.cogs += cogs
    rows.set(category, row)
  }
  for (const e of book.entries) {
    if (e.type !== 'income' || monthOf(e.date) !== month) continue
    add(e.category, e.amount, Math.max(0, e.cogs ?? 0))
  }
  for (const r of book.recurring) {
    if (r.type !== 'income') continue
    const amount = recurringAmountIn(r, month)
    if (!amount) continue
    add(r.category, amount, Math.max(0, r.cogs ?? 0))
  }
  return [...rows.entries()]
    .map(([category, row]) => ({
      category,
      revenue: row.revenue,
      cogs: row.cogs,
      margin: row.revenue > 0 ? ((row.revenue - row.cogs) / row.revenue) * 100 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
}

/** Owner's draw the month can support once the target margin is reserved. */
export function suggestedDraw(pnl: Pnl, targetMargin: number) {
  const reserve = (pnl.revenue * Math.max(0, targetMargin)) / 100
  return Math.max(0, pnl.netProfit - reserve)
}

/** Revenue needed to hit a target net profit margin, given current costs. */
export function revenueForTargetMargin(pnl: Pnl, targetMargin: number) {
  const fixedAndVariable = pnl.costOfSales + pnl.expenses
  const target = Math.min(95, Math.max(0, targetMargin)) / 100
  if (target >= 1) return Infinity
  // netProfit = revenue - costs = target * revenue
  return fixedAndVariable / (1 - target)
}

export function businessSummaryLine(book: Book, month: string): MonthSummary {
  return summaryFor(book, month)
}

export function plannedBusinessLines(book: Book, month: string, flex = 0) {
  return monthLines(book, month, flex)
}

export function recurringCogs(item: Recurring) {
  return Math.max(0, item.cogs ?? 0)
}
