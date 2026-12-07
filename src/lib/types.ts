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
  /**
   * Months (YYYY-MM) this rule does not apply to: paid early, cancelled, or a
   * bill that simply did not arrive. Kept on the rule so the forecast stays
   * honest without deleting the rule itself.
   */
  skipped?: string[]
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

/**
 * A recurring rule paid for a particular month, with the line that recorded it.
 *
 * Kept separately from `entries` because the payment is a fact (this bill was
 * paid on this date, for this much) while the rule is a plan. Deleting the
 * entry puts the bill back into the month's plan, which is what "undo a
 * payment" should mean.
 */
export interface RecurringPayment {
  ruleId: string
  month: string // YYYY-MM
  entryId: string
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
  /** Bills already paid, by rule and month. Optional so old books stay valid. */
  payments?: RecurringPayment[]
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
