import * as React from 'react'
import { cn } from '@/lib/utils'

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string
  hint?: string
  htmlFor?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-[12px] font-medium tracking-[0.01em] text-ink-soft">
        {label}
        {hint && <span className="ml-1.5 font-normal text-faint">{hint}</span>}
      </label>
      {children}
    </div>
  )
}

export const inputClass =
  'h-9 w-full rounded-[3px] border border-input bg-card px-2.5 text-[13px] text-ink outline-none transition-shadow placeholder:text-faint/80 focus-visible:border-pine focus-visible:ring-2 focus-visible:ring-pine/15'

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputClass, className)} {...props} />
  },
)

export function Select({
  className,
  children,
  ...props
}: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select className={cn(inputClass, 'appearance-none pr-8', className)} {...props}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 10 6"
        className="pointer-events-none absolute right-2.5 top-1/2 h-[6px] w-[10px] -translate-y-1/2 text-faint"
      >
        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[3px] border border-hair bg-paper p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'focusable rounded-[2px] px-2.5 py-1 text-[12px] transition-colors',
            value === o.value ? 'bg-pine text-primary-foreground' : 'text-ink-soft hover:bg-paper-deep',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function SectionHead({
  title,
  note,
  right,
}: {
  title: string
  note?: string
  right?: React.ReactNode
}) {
  return (
    <div className="section-head flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/20 pb-2">
      <div className="flex items-baseline gap-2.5">
        <h2 className="font-display text-[19px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
        {note && <span className="label text-[11.5px] text-faint">{note}</span>}
      </div>
      {right}
    </div>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-[3px] border border-dashed border-hair px-5 py-8">
      <p className="font-display text-[17px] text-ink">{title}</p>
      <p className="max-w-[46ch] text-[13px] leading-relaxed text-muted-foreground">{body}</p>
      {action}
    </div>
  )
}
