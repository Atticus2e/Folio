import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input, Segmented, Select } from '@/components/ui/field'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, todayISO, uid } from '@/lib/finance'
import {
  BUSINESS_EXPENSE_CATEGORIES,
  BUSINESS_INCOME_CATEGORIES,
  isCostOfSale,
  isDrawing,
} from '@/lib/business'
import type { Entry, EntryType } from '@/lib/types'

export function EntryDialog({
  open,
  onOpenChange,
  initial,
  onSave,
  onDelete,
  defaultDate,
  business = false,
  accountId,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initial?: Entry | null
  onSave: (entry: Entry) => void
  onDelete?: (id: string) => void
  defaultDate?: string
  business?: boolean
  accountId?: string
}) {
  const editing = Boolean(initial)
  const expenseCats = business ? BUSINESS_EXPENSE_CATEGORIES : EXPENSE_CATEGORIES
  const incomeCats = business ? BUSINESS_INCOME_CATEGORIES : INCOME_CATEGORIES

  const [type, setType] = useState<EntryType>(initial?.type ?? 'expense')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [category, setCategory] = useState(initial?.category ?? expenseCats[1])
  const [date, setDate] = useState(initial?.date ?? defaultDate ?? todayISO())
  const [cogs, setCogs] = useState(initial?.cogs ? String(initial.cogs) : '')
  const [error, setError] = useState('')

  // re-seed the form each time it opens on a different record or account
  const seed = `${accountId ?? ''}-${initial?.id ?? 'new'}-${open}-${defaultDate ?? ''}-${business}`
  const [seeded, setSeeded] = useState(seed)
  if (seeded !== seed) {
    setSeeded(seed)
    setType(initial?.type ?? 'expense')
    setDescription(initial?.description ?? '')
    setAmount(initial ? String(initial.amount) : '')
    setCategory(initial?.category ?? (initial?.type === 'income' ? incomeCats[0] : expenseCats[1]))
    setDate(initial?.date ?? defaultDate ?? todayISO())
    setCogs(initial?.cogs ? String(initial.cogs) : '')
    setError('')
  }

  const cats = type === 'income' ? incomeCats : expenseCats
  const showsCogs = business && type === 'income'

  function save() {
    const value = Number(amount)
    if (!description.trim()) {
      return setError(
        business ? 'Give this line a description, like “Invoice 1044 — Alder & Co”.' : 'Give this line a description, like “Weekly shop”.',
      )
    }
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount greater than zero.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Choose a date for this line.')
    const direct = Number(cogs)
    if (showsCogs && cogs.trim() && (!Number.isFinite(direct) || direct < 0)) {
      return setError('Cost of sales must be zero or more.')
    }
    if (showsCogs && direct > value) {
      return setError('Cost of sales is higher than the revenue on this line.')
    }
    onSave({
      id: initial?.id ?? uid(),
      date,
      description: description.trim(),
      category,
      amount: Math.round(value * 100) / 100,
      type,
      ...(showsCogs && cogs.trim() ? { cogs: Math.round(direct * 100) / 100 } : {}),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="panel-dialog max-w-[460px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
        <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
          <DialogTitle className="font-display text-[21px] font-medium">
            {editing ? 'Edit this line' : 'Write a new line'}
          </DialogTitle>
          <DialogDescription>
            {business
              ? 'Revenue and costs feed straight into the profit figures.'
              : 'Anything you add here is picked up by the ledger and the forecast.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3.5 px-5 py-4">
          <Segmented
            label="Entry type"
            value={type}
            onChange={(v) => {
              setType(v)
              setCategory(v === 'income' ? incomeCats[0] : expenseCats[1])
              setCogs('')
            }}
            options={[
              { value: 'expense', label: business ? 'Cost' : 'Money out' },
              { value: 'income', label: business ? 'Revenue' : 'Money in' },
            ]}
          />
          <Field label="Description" htmlFor="entry-desc">
            <Input
              id="entry-desc"
              autoFocus
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                business
                  ? type === 'income'
                    ? 'e.g. Invoice 1044 — Alder & Co'
                    : 'e.g. Studio rent'
                  : type === 'income'
                    ? 'e.g. Salary — August'
                    : 'e.g. Weekly shop'
              }
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={business && type === 'income' ? 'Revenue' : 'Amount'} htmlFor="entry-amount">
              <Input
                id="entry-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.00"
                className="num"
                onKeyDown={(e) => e.key === 'Enter' && save()}
              />
            </Field>
            <Field label="Date" htmlFor="entry-date">
              <Input id="entry-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          <Field
            label="Category"
            hint={business && type === 'expense' ? 'cost of sales or overhead' : undefined}
            htmlFor="entry-cat"
          >
            <Select
              id="entry-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {cats.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>

          {showsCogs && (
            <Field
              label="Cost of sales for this revenue"
              hint="optional"
              htmlFor="entry-cogs"
            >
              <Input
                id="entry-cogs"
                inputMode="decimal"
                value={cogs}
                onChange={(e) => setCogs(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0.00"
                className="num"
              />
              <p className="mt-1 text-[10.5px] leading-snug text-faint">
                What it cost you to earn this line — materials, contractors, fees. Leave blank if
                the cost is already logged as a cost-of-sales entry.
              </p>
            </Field>
          )}

          {business && type === 'expense' && (
            <p className="text-[10.5px] leading-snug text-faint">
              {isDrawing(category)
                ? 'Owner drawings come out of profit and are not treated as a running cost.'
                : isCostOfSale(category)
                  ? 'This sits above gross profit, as cost of sales.'
                  : 'This is a running cost: it comes out after gross profit.'}
            </p>
          )}

          {error && (
            <p role="alert" className="text-[12.5px] text-brick">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="m-0 flex items-center justify-between gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
          <div>
            {editing && onDelete && initial && (
              <Button
                variant="ghost"
                className="text-brick hover:bg-brick/10 hover:text-brick"
                onClick={() => {
                  onDelete(initial.id)
                  onOpenChange(false)
                }}
              >
                Delete line
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={save} className="bg-pine text-primary-foreground hover:bg-pine-soft">
              {editing ? 'Save changes' : 'Add to ledger'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
