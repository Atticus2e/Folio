export type EntryType = 'income' | 'expense'
export type Frequency = 'monthly' | 'quarterly' | 'annual'

export interface Entry {
  id: string
  date: string // YYYY-MM-DD
  description: string
  category: string
  amount: number // positive
  type: EntryType
  /** Business only: direct cost of earning this income line. */
  cogs?: number
}

export interface Recurring {
  id: string
  label: string
  category: string
  amount: number
  type: EntryType
  frequency: Frequency
  day: number // 1-31
  startMonth: string // YYYY-MM
  active: boolean
  /** Business only: direct cost incurred each time this income lands. */
  cogs?: number
}

export interface Goal {
  id: string
  name: string
  target: number
  saved: number
  monthly: number
  targetDate: string // YYYY-MM
  kind: string
}

export interface Book {
  version: 1
  openingMonth: string
  openingBalance: number
  entries: Entry[]
  budgets: Record<string, number>
  recurring: Recurring[]
  goals: Goal[]
  incomeFlex: number // percent adjustment for forecast income
}

export interface MonthSummary {
  month: string
  income: number
  spent: number
  upcoming: number
  savings: number
  net: number
  endBalance: number
  budgetTotal: number
  budgetSpent: number
}
