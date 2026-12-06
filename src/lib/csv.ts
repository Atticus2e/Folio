/**
 * A spreadsheet export of the ledger.
 *
 * The JSON backup is for restoring; this is for opening in Excel, Numbers or
 * Sheets, or handing to an accountant. It is deliberately flat: one row per
 * line, the fields an accountant expects, no nesting.
 *
 * Cells are quoted per RFC 4180 and a leading =, +, - or @ is prefixed with a
 * single quote so a description can never run as a formula in the spreadsheet.
 */

import type { Book } from './types'

const HEADER = [
  'Date',
  'Type',
  'Category',
  'Description',
  'Amount',
  'Cost of sales',
  'Recurring',
] as const

function cell(value: string | number): string {
  let text = String(value)
  if (/^[=+\-@]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function ledgerCsv(book: Book): string {
  const rows: string[] = [HEADER.join(',')]

  const entries = [...book.entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  for (const e of entries) {
    rows.push(
      [
        e.date,
        e.type,
        e.category,
        e.description,
        e.amount.toFixed(2),
        e.cogs !== undefined ? e.cogs.toFixed(2) : '',
        '',
      ]
        .map(cell)
        .join(','),
    )
  }

  // Rules are listed with their amount so a reader can see what is expected
  // each month, without pretending they are booked lines.
  for (const r of book.recurring) {
    rows.push(
      ['', r.type, r.category, `${r.label} (rule)`, r.amount.toFixed(2), '', r.frequency]
        .map(cell)
        .join(','),
    )
  }

  return rows.join('\r\n') + '\r\n'
}

export function downloadCsv(book: Book, name: string, now = new Date()) {
  const stamp = now.toISOString().slice(0, 10)
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const url = URL.createObjectURL(new Blob([ledgerCsv(book)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${slug || 'folio'}-ledger-${stamp}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
