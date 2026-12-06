import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { addMonths, currentMonth, goalStatus, money, monthLabel } from '@/lib/finance'
import type { Book, Goal } from '@/lib/types'
import { Ring } from '@/components/charts'
import { Button } from '@/components/ui/button'
import { Field, Input, SectionHead, Select } from '@/components/ui/field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const BUSINESS_PLANS = ['Buffer', 'Equipment', 'Hiring', 'Premises', 'Tax', 'Other']
const PERSONAL_PLANS = ['Safety', 'Travel', 'Home', 'Work', 'Family', 'Learning', 'Other']

export function GoalsView({
  book,
  business = false,
  onSave,
  onRemove,
}: {
  book: Book
  business?: boolean
  onSave: (g: Goal) => void
  onRemove: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Goal | null>(null)

  const totalTarget = book.goals.reduce((a, g) => a + g.target, 0)
  const totalSaved = book.goals.reduce((a, g) => a + g.saved, 0)
  const monthly = book.goals.reduce((a, g) => a + g.monthly, 0)
  const funded = book.goals.filter((g) => goalStatus(g).complete).length

  const sorted = [...book.goals].sort((a, b) => goalStatus(b).percent - goalStatus(a).percent)
  const monthlyIncome = book.recurring
    .filter((r) => r.active && r.type === 'income')
    .reduce((a, r) => a + (r.frequency === 'monthly' ? r.amount : r.amount / (r.frequency === 'quarterly' ? 3 : 12)), 0)

  return (
    <div className="mx-auto max-w-[1220px] px-4 pb-12 sm:px-8 sm:pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hair py-6">
        <div>
          <h2 className="font-display text-[30px] leading-none font-medium tracking-[-0.02em]">
            {business ? 'Plans' : 'Goals'}
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-[12.5px] text-ink-soft">
            {business
              ? 'Money the business is putting aside — a tax reserve, a buffer, new equipment — and what it takes each month to get there.'
              : 'Money you have set aside, and the monthly amount it takes to arrive on time. Changing a monthly figure updates the forecast immediately.'}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
          className="h-9 gap-1.5 rounded-[3px] bg-pine px-3.5 text-[13px] text-primary-foreground hover:bg-pine-soft"
        >
          <Plus className="size-4" /> {business ? 'Add a plan' : 'Add a goal'}
        </Button>
      </div>

      <section className="grid grid-cols-2 gap-x-8 gap-y-6 border-b border-hair py-6 sm:grid-cols-4">
        <Stat
          label={business ? 'Set aside so far' : 'Set aside so far'}
          value={money(totalSaved)}
          note={`of ${money(totalTarget)} across ${book.goals.length} ${business ? 'plans' : 'goals'}`}
        />
        <Stat label="Still to fund" value={money(Math.max(0, totalTarget - totalSaved))} note="at current monthly amounts" />
        <Stat
          label="Monthly commitment"
          value={money(monthly)}
          note={`${Math.round((monthly / Math.max(1, monthlyIncome)) * 100)}% of recurring income`}
        />
        <Stat
          label={business ? 'Plans funded' : 'Goals funded'}
          value={`${funded} / ${book.goals.length}`}
          note="target reached"
        />
      </section>

      <section className="py-7">
        <SectionHead title={business ? 'Every plan' : 'Every goal'} note="ordered by progress" />
        <div className="mt-4 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {sorted.map((g) => {
            const st = goalStatus(g)
            return (
              <article key={g.id} className="group border-b border-hair pb-5">
                <div className="flex items-start gap-4">
                  <div className="relative shrink-0">
                    <Ring percent={st.percent} size={58} />
                    <span className="absolute inset-0 grid place-items-center font-display text-[13px] text-ink">
                      {Math.round(st.percent)}%
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="truncate font-display text-[19px] font-medium text-ink">{g.name}</h3>
                      <span className="shrink-0 text-[10.5px] tracking-[0.03em] text-faint uppercase">{g.kind}</span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="num text-[15px] text-ink">{money(g.saved)}</span>
                      <span className="num text-[12px] text-faint">of {money(g.target)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-3 text-[11.5px]">
                  <div>
                    <div className="text-faint">Monthly</div>
                    <div className="num mt-0.5 text-ink">{money(g.monthly)}</div>
                  </div>
                  <div>
                    <div className="text-faint">To be on time</div>
                    <div className={`num mt-0.5 ${st.onTrack || st.complete ? 'text-pine' : 'text-brick'}`}>
                      {st.complete ? '—' : money(st.needed)}
                    </div>
                  </div>
                  <div>
                    <div className="text-faint">Target date</div>
                    <div className="num mt-0.5 text-ink">{monthLabel(g.targetDate, { short: true })}</div>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11.5px] text-faint">
                    {st.complete
                      ? 'Fully funded. You can move this money to another goal.'
                      : st.onTrack
                        ? `On schedule — ${st.monthsLeft} months left.`
                        : `Add ${money(st.gap)}/mo, or the date moves to ${st.projectedDate ? monthLabel(st.projectedDate, { short: true }) : 'later'}.`}
                  </p>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditing(g)
                        setOpen(true)
                      }}
                      className="focusable rounded-[2px] px-2 py-1 text-[11.5px] text-pine hover:bg-pine/[0.07]"
                    >
                      Adjust
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
        {book.goals.length === 0 && (
          <div className="mt-4 rounded-[3px] border border-dashed border-hair px-5 py-10">
            <p className="font-display text-[18px]">{business ? 'No plans yet.' : 'No goals yet.'}</p>
            <p className="mt-1 max-w-[44ch] text-[13px] text-muted-foreground">
              {business
                ? 'Start with a tax reserve or three months of running costs, then add equipment and hiring when the profit supports it.'
                : 'Start with something concrete — a safety buffer of three months of costs, or a trip with a date attached.'}
            </p>
          </div>
        )}
      </section>

      <GoalDialog
        business={business}
        open={open}
        onOpenChange={setOpen}
        initial={editing}
        onSave={(g) => {
          onSave(g)
          setOpen(false)
        }}
        onDelete={(id) => {
          onRemove(id)
          setOpen(false)
        }}
      />
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <div className="text-[11.5px] text-faint">{label}</div>
      <div className="num mt-1 text-[21px] font-medium tracking-[-0.02em] text-ink">{value}</div>
      <div className="mt-0.5 text-[11px] text-faint">{note}</div>
    </div>
  )
}

function GoalDialog({
  open,
  onOpenChange,
  initial,
  business,
  onSave,
  onDelete,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initial: Goal | null
  business: boolean
  onSave: (g: Goal) => void
  onDelete: (id: string) => void
}) {
  const [seed, setSeed] = useState('')
  const key = `${initial?.id ?? 'new'}-${open}`
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [saved, setSaved] = useState('')
  const [monthly, setMonthly] = useState('')
  const [targetDate, setTargetDate] = useState(addMonths(currentMonth(), 12))
  const [kind, setKind] = useState(business ? BUSINESS_PLANS[0] : PERSONAL_PLANS[0])
  const [error, setError] = useState('')

  if (seed !== key) {
    setSeed(key)
    setName(initial?.name ?? '')
    setTarget(initial ? String(initial.target) : '')
    setSaved(initial ? String(initial.saved) : '0')
    setMonthly(initial ? String(initial.monthly) : '')
    setTargetDate(initial?.targetDate ?? addMonths(currentMonth(), 12))
    setKind(initial?.kind ?? (business ? BUSINESS_PLANS[0] : PERSONAL_PLANS[0]))
    setError('')
  }

  function save() {
    const t = Number(target)
    const sv = Number(saved)
    const m = Number(monthly)
    if (!name.trim()) return setError('Give the goal a name you will recognise.')
    if (!Number.isFinite(t) || t <= 0) return setError('Enter a target amount above zero.')
    onSave({
      id: initial?.id ?? Math.random().toString(36).slice(2, 10),
      name: name.trim(),
      target: t,
      saved: Number.isFinite(sv) ? Math.max(0, sv) : 0,
      monthly: Number.isFinite(m) ? Math.max(0, m) : 0,
      targetDate,
      kind,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="panel-dialog max-w-[470px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
        <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
          <DialogTitle className="font-display text-[21px] font-medium">
            {initial
              ? business
                ? 'Adjust this plan'
                : 'Adjust this goal'
              : business
                ? 'A new plan'
                : 'A new goal'}
          </DialogTitle>
          <DialogDescription>
            {business
              ? 'Set money aside before it can be drawn, and let the forecast carry the monthly amount.'
              : 'The monthly amount is taken out of the plan before anything else.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5 px-5 py-4">
          <Field label="Name" htmlFor="goal-name">
            <Input id="goal-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={business ? 'e.g. Tax reserve' : 'e.g. Emergency fund'} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Target" hint="USD" htmlFor="goal-target">
              <Input
                id="goal-target"
                inputMode="decimal"
                className="num"
                value={target}
                onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="12000"
              />
            </Field>
            <Field label="Already saved" hint="USD" htmlFor="goal-saved">
              <Input
                id="goal-saved"
                inputMode="decimal"
                className="num"
                value={saved}
                onChange={(e) => setSaved(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Each month" hint="USD" htmlFor="goal-monthly">
              <Input
                id="goal-monthly"
                inputMode="decimal"
                className="num"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="400"
              />
            </Field>
            <Field label="Reach it by" htmlFor="goal-date">
              <Input id="goal-date" type="month" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </Field>
          </div>
          <Field label="Kind of goal" htmlFor="goal-kind">
            <Select id="goal-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {(business ? BUSINESS_PLANS : PERSONAL_PLANS).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
          </Field>
          {error && <p role="alert" className="text-[12.5px] text-brick">{error}</p>}
        </div>
        <DialogFooter className="m-0 flex items-center justify-between gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
          <div>
            {initial && (
              <Button variant="ghost" className="gap-1 text-brick hover:bg-brick/10 hover:text-brick" onClick={() => onDelete(initial.id)}>
                <Trash2 className="size-3.5" /> Remove
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save} className="bg-pine text-primary-foreground hover:bg-pine-soft">
              {initial ? 'Save goal' : 'Add goal'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
