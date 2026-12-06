import { BRAND } from '@/lib/brand'

/**
 * The name and its small mark. The mark is a folded sheet of ruled paper — a
 * folio page, not a logo lockup — and it inherits the active style's ink and pine
 * tokens so it never fights the palette.
 */
export function Wordmark({
  size = 'md',
  descriptor = true,
  promise = false,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg'
  descriptor?: boolean
  promise?: boolean
  className?: string
}) {
  const text =
    size === 'lg'
      ? 'text-[38px] leading-none tracking-[-0.03em]'
      : size === 'sm'
        ? 'text-[19px] leading-none tracking-[-0.02em]'
        : 'text-[34px] leading-none tracking-[-0.025em]'

  return (
    <span className={`inline-flex flex-col ${className}`}>
      <span className="inline-flex items-center gap-2.5">
        <Mark size={size} />
        <span className="inline-flex items-baseline gap-2">
          <span className={`font-display font-medium text-ink ${text}`}>{BRAND.name}</span>
          {descriptor && (
            <span
              className={`${
                size === 'lg' ? 'text-[12px]' : 'text-[10.5px]'
              } hidden tracking-[0.1em] text-faint uppercase sm:inline`}
            >
              {BRAND.descriptor}
            </span>
          )}
        </span>
      </span>
      {promise && (
        <span className="mt-1.5 pl-[34px] text-[11px] tracking-[0.12em] text-faint uppercase">
          {BRAND.promise}
        </span>
      )}
    </span>
  )
}

function Mark({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 26 : size === 'sm' ? 18 : 24
  return (
    <svg
      width={box}
      height={box}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
      data-wordmark-mark=""
    >
      {/* a folio sheet with its top corner folded */}
      <path
        d="M5.4 3.6h8.2l5 5v11.8a1.2 1.2 0 0 1-1.2 1.2H5.4a1.2 1.2 0 0 1-1.2-1.2V4.8a1.2 1.2 0 0 1 1.2-1.2Z"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinejoin="round"
        className="text-ink"
      />
      <path
        d="M13.6 3.7V8a.9.9 0 0 0 .9.9h4.2"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinejoin="round"
        className="text-ink"
      />
      <path
        d="M8 12h7M8 15.4h7M8 18.8h4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
        className="text-pine"
      />
    </svg>
  )
}
