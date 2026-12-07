import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, FileWarning, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/field'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, money } from '@/lib/finance'
import { buildRows, detectMapping, fingerprint, readCsv, type CsvTable, type DateOrder, type Mapping } from '@/lib/import'
import type { Book, Entry } from '@/lib/types'

/**
 * Bringing a bank statement in.
 *
 * Three steps, in one dialog:
 *   1. choose the exported file (CSV from any bank)
 *   2. check the columns it guessed, and correct them
 *   3. review what is new, then add it
 *
 * A statement almost always overlaps a book that is already running, so lines
 * that match an existing date, amount and description are left out. Importing
 * the same file twice adds nothing the second time.
 */

type Step = 'pick' | 'map' | 'review'

const MAX_BYTES = 8 * 1024 * 1024

export function ImportDialog({
  open,
  onOpenChange,
  book,
  business,
  onImport,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  book: Book
  business: boolean
  onImport: (entries: Array<Omit<Entry, 'id'>>) => void
}) {
  const [step, setStep] = useState<Step>('pick')
  const [table, setTable] = useState<CsvTable | null>(null)
  const [fileName, setFileName] = useState('')
  const [mapping, setMapping] = useState<Mapping | null>(null)
  // A default that is safe to leave: banks do not tell us what a line was for.
  const [category, setCategory] = useState(business ? 'Overhead' : 'Other')
  const [incomeCategory, setIncomeCategory] = useState(business ? 'Sales' : 'Other income')
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function reset() {
    setStep('pick')
    setTable(null)
    setMapping(null)
    setFileName('')
    setError(null)
    setDragging(false)
  }

  function close(next: boolean) {
    if (!next) reset()
    onOpenChange(next)
  }

  async function take(file: File | undefined | null) {
    if (!file) return
    setError(null)
    if (file.size > MAX_BYTES) {
      setError('That file is over 8 MB. Export a shorter date range and try again.')
      return
    }
    const text = await file.text()
    if (text.includes('\0')) {
      setError('That looks like a spreadsheet file, not a CSV. In Excel or Numbers choose File → Export → CSV.')
      return
    }
    const parsed = readCsv(text)
    if (parsed.rows.length < 2) {
      setError('No rows found. Is this a CSV export of transactions?')
      return
    }
    const guessed = detectMapping(parsed)
    if (guessed.date < 0) {
      setError('Could not find a date column. Choose the columns by hand below.')
    }
    setTable(parsed)
    setMapping(guessed)
    setFileName(file.name)
    setStep('map')
  }

  const preview = useMemo(() => {
    if (!table || !mapping) return []
    return buildRows(table, mapping).slice(0, 6)
  }, [table, mapping])

  const parsed = useMemo(() => {
    if (!table || !mapping) return []
    return buildRows(table, mapping)
  }, [table, mapping])

  const existing = useMemo(() => {
    const set = new Set(book.entries.map((e) => fingerprint(e.date, e.description, e.amount)))
    return set
  }, [book.entries])

  const fresh = useMemo(() => {
    const seen = new Set<string>()
    return parsed.filter((line) => {
      const key = fingerprint(line.date, line.description, line.amount)
      if (existing.has(key) || seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [parsed, existing])

  const duplicates = parsed.length - fresh.length
  const canImport = step === 'review' && fresh.length > 0

  function commit() {
    if (!canImport) return
    onImport(
      fresh.map((line) => ({
        date: line.date,
        description: line.description,
        category: line.type === 'income' ? incomeCategory : category,
        amount: line.amount,
        type: line.type,
      })),
    )
    reset()
    onOpenChange(false)
  }

  const columnOptions = (length: number) =>
    Array.from({ length }, (_, i) => (
      <option key={i} value={i}>
        {table?.rows[0]?.[i]?.trim().slice(0, 28) || `Column ${i + 1}`}
      </option>
    ))

  const categories = business
    ? {
        expense: ['Cost of sales', 'Overhead', 'Owner drawings', 'Other expense'],
        income: ['Sales', 'Other income'],
      }
    : { expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle>Import a bank statement</DialogTitle>
          <DialogDescription>
            {step === 'pick'
              ? 'Export transactions as CSV from your bank, then choose the file here.'
              : step === 'map'
                ? 'Check the columns. Nothing is added until you review it.'
                : 'Review what will be added.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'pick' && (
          <div className="mt-1">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                void take(e.dataTransfer.files?.[0])
              }}
              className={`flex flex-col items-center justify-center rounded-[4px] border border-dashed px-4 py-8 text-center transition-colors ${
                dragging ? 'border-pine bg-pine/[0.06]' : 'border-hair bg-paper'
              }`}
            >
              <Upload className="size-5 text-faint" aria-hidden="true" />
              <p className="mt-2 text-[13px] text-ink">Drop a CSV here, or choose one</p>
              <p className="mt-1 text-[11.5px] text-faint">Any bank's export, up to 8 MB</p>
              <Button variant="outline" className="mt-3 gap-1.5" onClick={() => input.current?.click()}>
                <Upload className="size-3.5" aria-hidden="true" />
                Choose file
              </Button>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="sr-only"
                aria-label="Statement file"
                onChange={(e) => {
                  void take(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
              A PDF statement cannot be read. In your bank's site look for <span className="text-ink">Download</span> or{' '}
              <span className="text-ink">Export</span> and pick CSV.
            </p>
            {error && <Note tone="bad">{error}</Note>}
          </div>
        )}

        {step === 'map' && table && mapping && (
          <div className="mt-1 space-y-3">
            <div className="flex items-center gap-2 text-[12px] text-faint">
              <Check className="size-3.5 text-pine" aria-hidden="true" />
              <span className="truncate text-ink">{fileName}</span>
              <span>· {table.rows.length - mapping.firstRow} rows</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Date column" htmlFor="imp-date">
                <Select
                  id="imp-date"
                  value={mapping.date}
                  onChange={(e) => setMapping({ ...mapping, date: Number(e.target.value) })}
                >
                  <option value={-1}>None</option>
                  {columnOptions(table.rows[0]?.length ?? 0)}
                </Select>
              </Field>
              <Field label="Description column" htmlFor="imp-desc">
                <Select
                  id="imp-desc"
                  value={mapping.description}
                  onChange={(e) => setMapping({ ...mapping, description: Number(e.target.value) })}
                >
                  <option value={-1}>Imported line</option>
                  {columnOptions(table.rows[0]?.length ?? 0)}
                </Select>
              </Field>
              <Field label="Amount column" htmlFor="imp-amount">
                <Select
                  id="imp-amount"
                  value={mapping.amount}
                  onChange={(e) => setMapping({ ...mapping, amount: Number(e.target.value) })}
                >
                  <option value={-1}>Two columns (out / in)</option>
                  {columnOptions(table.rows[0]?.length ?? 0)}
                </Select>
              </Field>
              {mapping.amount < 0 ? (
                <Field label="Money out / Money in" htmlFor="imp-debit">
                  <div className="flex gap-2">
                    <Select
                      id="imp-debit"
                      aria-label="Money out column"
                      value={mapping.debit}
                      onChange={(e) => setMapping({ ...mapping, debit: Number(e.target.value) })}
                    >
                      <option value={-1}>None</option>
                      {columnOptions(table.rows[0]?.length ?? 0)}
                    </Select>
                    <Select
                      aria-label="Money in column"
                      value={mapping.credit}
                      onChange={(e) => setMapping({ ...mapping, credit: Number(e.target.value) })}
                    >
                      <option value={-1}>None</option>
                      {columnOptions(table.rows[0]?.length ?? 0)}
                    </Select>
                  </div>
                </Field>
              ) : (
                <Field label="Dates are written" htmlFor="imp-order">
                  <Select
                    id="imp-order"
                    value={mapping.dateOrder}
                    onChange={(e) => setMapping({ ...mapping, dateOrder: e.target.value as DateOrder })}
                  >
                    <option value="dmy">Day / Month / Year</option>
                    <option value="mdy">Month / Day / Year</option>
                  </Select>
                </Field>
              )}
            </div>

            <label className="flex items-center gap-2 text-[12px] text-ink-soft">
              <input
                type="checkbox"
                checked={mapping.firstRow === 1}
                onChange={(e) => setMapping({ ...mapping, firstRow: e.target.checked ? 1 : 0 })}
                className="size-3.5 accent-[var(--db-pine)]"
              />
              The first row is a heading, not a transaction
            </label>

            {preview.length > 0 ? (
              <div className="rounded-[3px] border border-hair">
                <div className="border-b border-hair bg-paper px-2.5 py-1.5 text-[10.5px] uppercase tracking-wide text-faint">
                  First lines
                </div>
                <ul>
                  {preview.map((line, i) => (
                    <li
                      key={i}
                      className="flex items-baseline gap-2 border-b border-hair/60 px-2.5 py-1.5 text-[12px] last:border-0"
                    >
                      <span className="num shrink-0 text-[11px] text-faint">{line.date}</span>
                      <span className="min-w-0 flex-1 truncate">{line.description}</span>
                      <span className={`num shrink-0 ${line.type === 'income' ? 'text-pine' : 'text-ink'}`}>
                        {line.type === 'income' ? '+' : '−'}
                        {money(line.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <Note tone="warn">
                Nothing in this file reads as a transaction yet. Check the date and amount columns.
              </Note>
            )}
            {error && <Note tone="bad">{error}</Note>}
          </div>
        )}

        {step === 'review' && (
          <div className="mt-1 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Tally label="Ready" value={String(fresh.length)} tone="pine" />
              <Tally label="Already in the book" value={String(duplicates)} />
              <Tally label="Unreadable rows" value={String(table ? table.rows.length - mapping!.firstRow - parsed.length : 0)} />
            </div>

            {fresh.length > 0 ? (
              <>
                {duplicates > 0 && (
                  <p className="text-[12px] text-muted-foreground">
                    {duplicates === 1 ? 'One line is already here' : `${duplicates} lines are already here`} and
                    will be left out.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Category for money out" htmlFor="imp-cat">
                    <Select id="imp-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                      {categories.expense.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Category for money in" htmlFor="imp-incat">
                    <Select id="imp-incat" value={incomeCategory} onChange={(e) => setIncomeCategory(e.target.value)}>
                      {categories.income.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <p className="text-[11.5px] text-faint">
                  Every line lands under one of these two, so a statement arrives tidy. Recategorise any line later
                  from the ledger.
                </p>
              </>
            ) : (
              <Note tone="warn">
                Nothing new here. Every line in this file already matches the book.
              </Note>
            )}
          </div>
        )}

        <DialogFooter className="mt-4 gap-2">
          {step !== 'pick' && (
            <Button
              variant="outline"
              onClick={() => {
                if (step === 'review') setStep('map')
                else reset()
                setError(null)
              }}
            >
              Back
            </Button>
          )}
          {step === 'map' && (
            <Button onClick={() => setStep('review')} disabled={parsed.length === 0}>
              Review {parsed.length > 0 ? `${parsed.length} lines` : ''}
            </Button>
          )}
          {step === 'review' && (
            <Button onClick={commit} disabled={!canImport}>
              Add {fresh.length} {fresh.length === 1 ? 'line' : 'lines'}
            </Button>
          )}
          {step === 'pick' && (
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Note({ tone, children }: { tone: 'bad' | 'warn'; children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className={`flex gap-2 rounded-[3px] px-2.5 py-2 text-[12px] leading-relaxed ${
        tone === 'bad' ? 'bg-brick/[0.08] text-brick' : 'bg-ochre/[0.12] text-ink'
      }`}
    >
      {tone === 'bad' ? (
        <FileWarning className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
    </p>
  )
}

function Tally({ label, value, tone }: { label: string; value: string; tone?: 'pine' }) {
  return (
    <div className="rounded-[3px] border border-hair bg-paper px-2.5 py-2">
      <div className={`num text-[17px] leading-tight ${tone === 'pine' ? 'text-pine' : 'text-ink'}`}>{value}</div>
      <div className="mt-0.5 text-[10.5px] leading-snug text-faint">{label}</div>
    </div>
  )
}
