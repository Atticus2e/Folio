import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { EXPENSE_CATEGORIES, money } from '@/lib/finance'

export function BudgetDialog({
  open,
  onOpenChange,
  budgets,
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  budgets: Record<string, number>
  onSave: (b: Record<string, number>) => void
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, budgets[c] ? String(budgets[c]) : ''])),
  )
  const [seed, setSeed] = useState(false)

  if (open && !seed) {
    setSeed(true)
    setDraft(Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, budgets[c] ? String(budgets[c]) : ''])))
  }
  if (!open && seed) setSeed(false)

  const total = Object.values(draft).reduce((a, v) => a + (Number(v) || 0), 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="panel-dialog max-w-[560px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
        <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
          <DialogTitle className="font-display text-[21px] font-medium">What you mean to spend</DialogTitle>
          <DialogDescription>
            Leave a category blank to stop tracking it. Totals show against the month.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[52vh] overflow-y-auto px-5 py-4">
          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {EXPENSE_CATEGORIES.map((cat) => (
              <label key={cat} className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] text-ink-soft">{cat}</span>
                <span className="flex w-[104px] items-center gap-1">
                  <span className="text-[11.5px] text-faint">$</span>
                  <Input
                    inputMode="decimal"
                    aria-label={`${cat} budget`}
                    className="num h-8 text-right"
                    value={draft[cat] ?? ''}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [cat]: e.target.value.replace(/[^\d.]/g, '') }))
                    }
                    placeholder="—"
                  />
                </span>
              </label>
            ))}
          </div>
        </div>
        <DialogFooter className="m-0 flex items-center justify-between gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
          <span className="text-[12px] text-ink-soft">
            Total <span className="num ml-1 text-ink">{money(total)}</span>
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              className="bg-pine text-primary-foreground hover:bg-pine-soft"
              onClick={() => {
                const next: Record<string, number> = {}
                for (const [k, v] of Object.entries(draft)) {
                  const n = Number(v)
                  if (Number.isFinite(n) && n > 0) next[k] = n
                }
                onSave(next)
                onOpenChange(false)
              }}
            >
              Save budgets
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
