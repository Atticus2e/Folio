/**
 * Reading a bank's CSV export.
 *
 * Banks agree on nothing: column order, date format, whether money out is
 * negative, one amount column or two, a header row or not. So this works in
 * two steps:
 *
 *   1. `readCsv` turns text into rows of cells, handling quotes, semicolons,
 *      tabs and a byte-order mark.
 *   2. `detectMapping` guesses which column is the date, description and amount,
 *      using the header names and what the cells actually contain, and returns
 *      a mapping the reader can correct.
 *
 * `buildRows` then turns mapped rows into ledger lines, dropping anything the
 * bank appended (balance columns, footers) that does not parse.
 */

export type CsvCell = string
export type CsvRow = CsvCell[]

export interface CsvTable {
  rows: CsvRow[]
  /** The detected delimiter, kept so the mapping can be re-read. */
  delimiter: string
}

/** Splits text into rows and cells, honouring quotes and common delimiters. */
export function readCsv(text: string): CsvTable {
  // Excel on Windows writes a BOM; left in place it corrupts the first header.
  const clean = text.replace(/^\uFEFF/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
  const counts: Record<string, number> = {
    ',': (firstLine.match(/,/g) ?? []).length,
    ';': (firstLine.match(/;/g) ?? []).length,
    '\t': (firstLine.match(/\t/g) ?? []).length,
  }
  const delimiter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]

  const rows: CsvRow[] = []
  let row: CsvRow = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
      continue
    }
    if (ch === '"') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }

  return { rows: rows.filter((r) => r.some((c) => c.trim() !== '')), delimiter }
}

/** Whether a column reads its dates as day/month or month/day. */
export type DateOrder = 'dmy' | 'mdy'

export interface Mapping {
  /** Index of the date column, or -1 when there is none. */
  date: number
  description: number
  /** A single signed amount column. */
  amount: number
  /** OR separate out/in columns; -1 when unused. */
  debit: number
  credit: number
  /** Row index the data starts at; 1 when the first row is a header. */
  firstRow: number
  /** How to read an ambiguous date like 03/04/2026. */
  dateOrder: DateOrder
  /**
   * A column that says DEBIT/CREDIT (or DR/CR) per row. Some banks write every
   * amount positive and put the direction here instead of a minus sign.
   */
  typeColumn: number
}

const MONTHS = [
  'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
]

/**
 * Reads the dates banks actually write and returns YYYY-MM-DD.
 *
 * Handles ISO, D/M/Y and M/D/Y, dash/slash/dot separators, two- and four-digit
 * years, and month names. A bare number (an Excel serial date) is refused
 * rather than silently misread.
 */
export function parseDate(raw: string, order: DateOrder = 'dmy'): string | null {
  const text = raw.trim()
  if (!text) return null

  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (iso) return valid(Number(iso[1]), Number(iso[2]), Number(iso[3]))

  const numeric = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (numeric) {
    let year = Number(numeric[3])
    if (year < 100) year += year < 70 ? 2000 : 1900
    const a = Number(numeric[1])
    const b = Number(numeric[2])
    // A number above 12 settles the order on its own.
    if (a > 12 && b <= 12) return valid(year, b, a)
    if (b > 12 && a <= 12) return valid(year, a, b)
    return order === 'mdy' ? valid(year, a, b) : valid(year, b, a)
  }

  // 3 Feb 2026 / 3-Feb-26
  const dayFirst = text.match(/^(\d{1,2})[ -]([A-Za-z]{3,})\.?[ -,]+(\d{2,4})/)
  if (dayFirst) {
    const month = MONTHS.indexOf(dayFirst[2].slice(0, 3).toLowerCase()) + 1
    if (month > 0) {
      let year = Number(dayFirst[3])
      if (year < 100) year += year < 70 ? 2000 : 1900
      return valid(year, month, Number(dayFirst[1]))
    }
  }

  // Feb 3, 2026
  const monthFirst = text.match(/^([A-Za-z]{3,})\.?[ -](\d{1,2})[ ,-]+(\d{2,4})/)
  if (monthFirst) {
    const month = MONTHS.indexOf(monthFirst[1].slice(0, 3).toLowerCase()) + 1
    if (month > 0) {
      let year = Number(monthFirst[3])
      if (year < 100) year += year < 70 ? 2000 : 1900
      return valid(year, month, Number(monthFirst[2]))
    }
  }

  return null
}

function valid(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if (year < 1900 || year > 2200) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * Reads "1,234.56", "1.234,56", "(45.00)" and "$-12.00" as numbers.
 * "12.00 CR" is positive, "12.00 DR" negative.
 */
export function parseAmount(raw: string): number | null {
  let text = raw.trim()
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (/\bdr$|debit$/i.test(text)) negative = true
  text = text.replace(/[^\d.,-]/g, '')
  if (text.startsWith('-')) {
    negative = true
    text = text.slice(1)
  }
  // Whichever of . or , came last is the decimal separator.
  const lastDot = text.lastIndexOf('.')
  const lastComma = text.lastIndexOf(',')
  if (lastComma > lastDot) {
    text = text.replace(/\./g, '').replace(',', '.')
  } else {
    text = text.replace(/,/g, '')
  }
  const value = Number(text)
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}

/**
 * Whether a cell looks like money rather than a date, time, account number or
 * word. Deliberately strict: time columns ("09:12") and long identifiers are
 * the usual things a loose number test swallows.
 */
function moneyLike(raw: string): boolean {
  const text = raw.trim()
  if (!text) return false
  if (/[:;]/.test(text)) return false
  const words = text
    .replace(/\b(CR|DR|USD|EUR|GBP|CHF|AUD|CAD|NZD|JPY|SEK|NOK|DKK|INR)\b/gi, '')
    .replace(/[^A-Za-z]/g, '')
  if (words.length > 1) return false
  const cleaned = text.replace(/[()\s$£€¥₹]/g, '').replace(/(CR|DR)$/i, '')
  if (!/\d/.test(cleaned)) return false
  const grouped = /^[+-]?\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(cleaned)
  const plain = /^[+-]?\d+([.,]\d{1,2})?$/.test(cleaned)
  if (!grouped && !plain) return false
  // Account and reference numbers are long and have no decimal part.
  if (!/[.,]\d{1,2}$/.test(cleaned) && cleaned.replace(/\D/g, '').length > 7) return false
  return true
}

type ColumnRole = 'date' | 'description' | 'amount' | 'debit' | 'credit' | 'balance' | 'ignore' | null

const HEADER_ROLES: Array<[RegExp, ColumnRole]> = [
  [/\b(balance|running bal)\b/i, 'balance'],
  [/\b(debit|withdrawals?|money out|paid out|outflow)\b/i, 'debit'],
  [/\b(credit|deposits?|money in|paid in|inflow)\b/i, 'credit'],
  [/\b(amount|value|sum)\b/i, 'amount'],
  [/\b(date|posted|posting|booking|transaction date|value date)\b/i, 'date'],
  [/\b(description|payee|merchant|narrative|details|memo|particulars|reference|note|name)\b/i, 'description'],
  [/\b(number|account|acct|type|category|code|time|currency|ref)\b/i, 'ignore'],
]

function headerRole(cell: string): ColumnRole {
  const text = cell.trim()
  if (!text) return null
  for (const [pattern, role] of HEADER_ROLES) if (pattern.test(text)) return role
  return null
}

interface ColumnStats {
  col: number
  role: ColumnRole
  dates: number
  money: number
  negatives: number
  letters: number
  textLength: number
  /** Rows whose cell is a direction word: debit, credit, dr, cr, withdrawal. */
  directions: number
}

/** Guesses the mapping using header names, then what the cells contain. */
export function detectMapping(table: CsvTable): Mapping {
  const sample = table.rows.slice(0, 30)
  const width = Math.max(...sample.map((r) => r.length), 0)
  if (!width) {
    return {
      date: -1, description: -1, amount: -1, debit: -1, credit: -1,
      firstRow: 0, dateOrder: 'dmy', typeColumn: -1,
    }
  }

  // A header row names things; a data row has a date and money in it.
  const first = sample[0] ?? []
  const headerish = first.filter((c) => headerRole(c) !== null).length
  const firstRow = headerish >= 2 ? 1 : 0
  const data = sample.slice(firstRow)

  const stats: ColumnStats[] = []
  for (let col = 0; col < width; col++) {
    const s: ColumnStats = {
      col,
      role: firstRow ? headerRole(first[col] ?? '') : null,
      dates: 0,
      money: 0,
      negatives: 0,
      letters: 0,
      textLength: 0,
      directions: 0,
    }
    for (const row of data) {
      const cell = (row[col] ?? '').trim()
      if (!cell) continue
      if (parseDate(cell)) s.dates++
      else if (moneyLike(cell)) {
        s.money++
        const value = parseAmount(cell)
        if (value !== null && value < 0) s.negatives++
        else if (/^\s*\(/.test(cell) || /\bdr$/i.test(cell)) s.negatives++
      }
      if (/^(debit|credit|dr|cr|withdrawal|deposit|payment|purchase|refund)$/i.test(cell)) {
        s.directions++
      }
      const letters = cell.replace(/[^A-Za-z]/g, '')
      if (letters.length >= 2) {
        s.letters++
        s.textLength += cell.length
      }
    }
    stats.push(s)
  }

  const usable = stats.filter((s) => s.dates === 0)
  const byRole = (role: ColumnRole) => stats.find((s) => s.role === role) ?? null

  // Date: trust the header, else the column that parses most often.
  let date = -1
  const namedDate = stats.filter((s) => s.role === 'date').sort((a, b) => b.dates - a.dates)[0]
  if (namedDate) date = namedDate.col
  else {
    const best = [...stats].sort((a, b) => b.dates - a.dates)[0]
    if (best && best.dates > 0) date = best.col
  }

  const balance = byRole('balance')?.col ?? -1
  const moneyCols = usable
    .filter((s) => s.col !== date && s.col !== balance && s.money > 0)
    .sort((a, b) => b.money - a.money)

  let amount = -1
  let debit = -1
  let credit = -1

  const namedDebit = byRole('debit')
  const namedCredit = byRole('credit')
  if (namedDebit && namedDebit.col !== date && namedCredit && namedCredit.col !== date) {
    debit = namedDebit.col
    credit = namedCredit.col
  } else if (namedDebit && namedDebit.col !== date && !byRole('amount')) {
    // An "Amount" beside a "Debit" is the signed figure; a lone Debit is out.
    debit = namedDebit.col
  } else {
    const namedAmount = byRole('amount')
    if (namedAmount && namedAmount.col !== date && namedAmount.col !== balance) amount = namedAmount.col
    else if (moneyCols.length === 1) amount = moneyCols[0].col
    else if (moneyCols.length >= 2) {
      // Prefer a column that mixes signs: that is a signed amount. Otherwise
      // two equal money columns are almost always out then in.
      const signed = moneyCols.find((s) => s.negatives > 0)
      if (signed) amount = signed.col
      else {
        debit = moneyCols[0].col
        credit = moneyCols[1].col
      }
    }
  }

  // Description: the wordiest column that is not doing another job.
  const taken = new Set([date, amount, debit, credit, balance])
  const named = stats
    .filter((s) => s.role === 'description' && !taken.has(s.col) && s.letters > 0)
    .sort((a, b) => b.textLength - a.textLength)[0]
  const plain = stats
    .filter((s) => !taken.has(s.col) && s.letters > 0 && s.role !== 'ignore')
    .sort((a, b) => b.textLength - a.textLength)[0]
  const anyText = stats
    .filter((s) => !taken.has(s.col) && s.letters > 0)
    .sort((a, b) => b.textLength - a.textLength)[0]
  const description = named?.col ?? plain?.col ?? anyText?.col ?? -1

  // Day-first or month-first? Let the numbers above 12 settle it.
  let dmy = 0
  let mdy = 0
  if (date >= 0) {
    for (const row of data) {
      const match = (row[date] ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}$/)
      if (!match) continue
      if (Number(match[1]) > 12) dmy++
      if (Number(match[2]) > 12) mdy++
    }
  }
  const dateOrder: DateOrder = mdy > dmy ? 'mdy' : 'dmy'

  // A direction column only matters if it is mostly direction words.
  const direction = stats
    .filter((s) => !taken.has(s.col) && s.col !== description && s.directions >= 2)
    .sort((a, b) => b.directions - a.directions)[0]
  const typeColumn = direction ? direction.col : -1

  return { date, description, amount, debit, credit, firstRow, dateOrder, typeColumn }
}

export interface ImportedLine {
  date: string
  description: string
  amount: number
  type: 'income' | 'expense'
}

/** Turns mapped rows into lines, skipping rows that do not parse. */
export function buildRows(table: CsvTable, mapping: Mapping): ImportedLine[] {
  const out: ImportedLine[] = []
  for (let i = mapping.firstRow; i < table.rows.length; i++) {
    const row = table.rows[i]
    const date = mapping.date >= 0 ? parseDate(row[mapping.date] ?? '', mapping.dateOrder) : null
    if (!date) continue

    let value: number | null = null
    if (mapping.amount >= 0) {
      value = parseAmount(row[mapping.amount] ?? '')
    } else {
      const out_ = mapping.debit >= 0 ? parseAmount(row[mapping.debit] ?? '') : null
      const in_ = mapping.credit >= 0 ? parseAmount(row[mapping.credit] ?? '') : null
      if (out_ && out_ !== 0) value = -Math.abs(out_)
      else if (in_ && in_ !== 0) value = Math.abs(in_)
    }
    if (value === null || value === 0) continue

    // "Amount 64.32" with "Type DEBIT" means money out, not in.
    if (mapping.typeColumn >= 0 && value > 0) {
      const kind = (row[mapping.typeColumn] ?? '').trim()
      if (/^(debit|dr|withdrawal|payment|purchase)$/i.test(kind)) value = -value
      else if (/^(credit|cr|deposit|refund)$/i.test(kind)) value = Math.abs(value)
    }

    const description =
      (mapping.description >= 0 ? row[mapping.description]?.trim() : '') || 'Imported line'

    out.push({
      date,
      description: description.slice(0, 120),
      amount: Math.abs(value),
      type: value < 0 ? 'expense' : 'income',
    })
  }
  return out
}

/**
 * Lines already in the book, as a set, so importing the same statement twice
 * does not double the ledger. Dates, amounts and descriptions must all match.
 */
export function fingerprint(date: string, description: string, amount: number) {
  return `${date}|${amount.toFixed(2)}|${description.trim().toLowerCase()}`
}
