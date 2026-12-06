import { useEffect, useRef, useState } from 'react'
import { Building2, Check, ChevronDown, LogOut, Plus, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { money, monthLabel, currentMonth } from '@/lib/finance'
import type { Book } from '@/lib/types'
import { accountLabel, initials, type Account } from '@/lib/accounts'
import { BRAND } from '@/lib/brand'
import { Wordmark } from '@/components/Wordmark'

import { ThemeShortcut } from '@/views/SettingsView'
import type { ThemeId } from '@/lib/settings'

export type Tab = 'plain' | 'business' | 'ledger' | 'ahead' | 'goals' | 'settings'

const PERSONAL_TABS: { id: Tab; label: string }[] = [
  { id: 'plain', label: 'This month' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'ahead', label: 'The year ahead' },
  { id: 'goals', label: 'Goals' },
  { id: 'settings', label: 'Settings' },
]

const BUSINESS_TABS: { id: Tab; label: string }[] = [
  { id: 'business', label: 'This month' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'ahead', label: 'The year ahead' },
  { id: 'goals', label: 'Plans' },
  { id: 'settings', label: 'Settings' },
]

export function Masthead({
  book,
  tab,
  onTab,
  onNew,
  household,
  business,
  account,
  onSignOut,
  theme,
  onTheme,
  sync,
}: {
  book: Book
  tab: Tab
  onTab: (t: Tab) => void
  onNew: () => void
  household: string
  business: string | null
  account: Account
  onSignOut: () => void
  theme: ThemeId
  onTheme: (t: ThemeId) => void
  sync?: React.ReactNode
}) {
  const now = new Date()
  const dateLine = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const tabs = business ? BUSINESS_TABS : PERSONAL_TABS

  return (
    <header className="border-b border-ink/15">
      <div className="safe-top mx-auto flex max-w-[1220px] flex-wrap items-end justify-between gap-3 px-4 pb-3 sm:gap-4 sm:px-8 sm:pb-4 sm:pt-7">
        <div className="settle flex min-w-0 items-end gap-4">
          <div>
            <div className="flex items-baseline gap-2.5">
              <h1 aria-label={BRAND.name}>
                <Wordmark size="md" className="text-ink" />
              </h1>
              <span className="mb-0.5 max-w-[190px] truncate text-[12.5px] text-faint">
                {household}
              </span>
              {business && (
                <span className="label mb-0.5 hidden items-center gap-1 rounded-[2px] border border-hair px-1.5 py-0.5 text-[9.5px] tracking-[0.08em] text-faint uppercase sm:inline-flex">
                  <Building2 className="size-2.5" />
                  Business
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[12px] text-ink-soft">
              {dateLine} · opened with {money(book.openingBalance)} in{' '}
              {monthLabel(book.openingMonth)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-[12px] text-faint md:block">Saved to your account</span>
          <ThemeShortcut theme={theme} onTheme={onTheme} />
          {sync}
          <AccountMenu
            account={account}
            onSignOut={onSignOut}
            onSettings={() => onTab('settings')}
            onSwitchKind={() => onTab('settings')}
          />
          <Button
            onClick={onNew}
            className="h-9 gap-1.5 rounded-[3px] bg-pine px-3.5 text-[13px] text-primary-foreground hover:bg-pine-soft"
          >
            <Plus className="size-4" />
            Write a line
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-[1220px] px-5 sm:px-8">
        <nav aria-label="Sections (desktop)" className="tab-strip -mb-px flex gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`focusable relative whitespace-nowrap px-1.5 py-2.5 text-[12px] tracking-[-0.01em] transition-colors sm:px-3 sm:text-[13px] sm:tracking-normal ${
                tab === t.id
                  ? 'text-ink after:absolute after:inset-x-1.5 sm:after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-pine'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span className="ml-auto hidden items-center pb-2 text-[11.5px] text-faint md:flex">
            Planning month · {monthLabel(currentMonth())}
          </span>
        </nav>
      </div>
    </header>
  )
}

/* ---------- account chip ---------- */

function AccountMenu({
  account,
  onSignOut,
  onSettings,
  onSwitchKind,
}: {
  account: Account
  onSignOut: () => void
  onSettings: () => void
  onSwitchKind: () => void
}) {
  const [open, setOpen] = useState(false)
  const holder = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(event: MouseEvent) {
      if (!holder.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={holder} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${accountLabel(account, account.name)}`}
        className="focusable flex h-8 items-center gap-1.5 rounded-[3px] border border-hair pl-1 pr-1.5 text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
      >
        <Avatar account={account} />
        <ChevronDown className="size-3 text-faint" />
      </button>

      {open && (
        <div
          role="menu"
          className="panel absolute right-0 z-40 mt-1.5 w-[248px] rounded-[5px] border border-hair bg-card p-1.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.28)]"
        >
          <div className="flex items-center gap-2 px-1.5 py-1.5">
            <Avatar account={account} large />
            <div className="min-w-0">
              <p className="truncate text-[12.5px] text-ink">
                {account.business?.name || account.name}
              </p>
              <p className="truncate text-[10.5px] text-faint">{account.email}</p>
            </div>
          </div>
          <p className="px-1.5 pb-1.5 text-[10.5px] text-faint">
            {account.kind === 'business' ? 'Business account' : 'Personal account'}
            {account.provider === 'google' ? ' · Google' : ''} · saved online
          </p>

          <div className="my-1 h-px bg-hair" />

          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onSettings()
            }}
            className="focusable flex w-full items-center gap-2 rounded-[3px] px-1.5 py-1.5 text-left text-[12px] text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <Settings2 className="size-3.5 text-faint" />
            Account & settings
          </button>

          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onSwitchKind()
            }}
            className="focusable flex w-full items-center gap-2 rounded-[3px] px-1.5 py-1.5 text-left text-[12px] text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <Building2 className="size-3.5 text-faint" />
            {account.kind === 'business' ? 'Switch to personal' : 'Switch to business'}
          </button>

          <div className="my-1 h-px bg-hair" />

          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onSignOut()
            }}
            className="focusable flex w-full items-center gap-2 rounded-[3px] px-1.5 py-1.5 text-left text-[12px] text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <LogOut className="size-3.5 text-faint" />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function Avatar({ account, large }: { account: Account; large?: boolean }) {
  const size = large ? 'size-7' : 'size-6'
  if (account.avatarUrl) {
    return (
      <img
        src={account.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={`${size} shrink-0 rounded-full border border-hair object-cover`}
      />
    )
  }
  return (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-full bg-paper-deep text-[10px] font-medium text-ink-soft`}
      aria-hidden="true"
    >
      {initials(account.business?.name || account.name)}
    </span>
  )
}
