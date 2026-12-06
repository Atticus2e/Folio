import { Cloud, CloudOff, Loader2, TriangleAlert } from 'lucide-react'
import type { SyncStatus } from '@/lib/store'

/**
 * A single quiet line under the masthead. Cloud saves are invisible when they
 * work, so this only earns space when something is unsaved, offline, or needs a
 * decision.
 */
export function SyncBadge({
  status,
  onRetry,
  compact = false,
}: {
  status: SyncStatus
  onRetry: () => void
  compact?: boolean
}) {
  if (status === 'synced') {
    return (
      <span
        className={`flex items-center gap-1.5 text-[11px] text-faint ${compact ? '' : 'ml-auto'}`}
        title="Saved to your Folio account"
      >
        <Cloud className="size-3.5 text-pine/70" />
        Saved
      </span>
    )
  }

  if (status === 'loading') {
    return (
      <span className={`flex items-center gap-1.5 text-[11px] text-faint ${compact ? '' : 'ml-auto'}`}>
        <Loader2 className="size-3.5 animate-spin" />
        Opening
      </span>
    )
  }

  if (status === 'saving') {
    return (
      <span className={`flex items-center gap-1.5 text-[11px] text-ink-soft ${compact ? '' : 'ml-auto'}`}>
        <Loader2 className="size-3.5 animate-spin" />
        Saving
      </span>
    )
  }

  if (status === 'conflict') {
    return (
      <span className={`flex items-center gap-1.5 text-[11px] text-ochre ${compact ? '' : 'ml-auto'}`}>
        <TriangleAlert className="size-3.5" />
        Changed elsewhere
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      className={`focusable flex items-center gap-1.5 rounded-[3px] text-[11px] text-ochre hover:underline ${
        compact ? '' : 'ml-auto'
      }`}
      title="Not saved to the server yet. Your figures are safe on this device."
    >
      <CloudOff className="size-3.5" />
      Offline — kept on this device
    </button>
  )
}

/**
 * Shown when another device saved first. Neither copy is thrown away until the
 * reader picks one, because both may contain real work.
 */
export function ConflictBar({
  onKeepMine,
  onKeepTheirs,
}: {
  onKeepMine: () => void
  onKeepTheirs: () => void
}) {
  return (
    <div
      role="alert"
      className="border-b border-ochre/30 bg-ochre/10 px-4 py-2.5 text-[12px] text-ochre sm:px-8"
    >
      <div className="mx-auto flex max-w-[1220px] flex-wrap items-center gap-x-3 gap-y-2">
        <TriangleAlert className="size-4 shrink-0" />
        <span className="flex-1">This book was changed on another device.</span>
        <button
          type="button"
          onClick={onKeepTheirs}
          className="focusable rounded-[3px] border border-ochre/40 px-2.5 py-1 text-[11.5px] hover:bg-ochre/10"
        >
          Use the other device's copy
        </button>
        <button
          type="button"
          onClick={onKeepMine}
          className="focusable rounded-[3px] bg-ochre px-2.5 py-1 text-[11.5px] text-white hover:opacity-90"
        >
          Keep this device's copy
        </button>
      </div>
    </div>
  )
}
