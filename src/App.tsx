import { useEffect, useState } from 'react'
import { Masthead, type Tab } from '@/components/Masthead'
import { TabBar } from '@/components/TabBar'
import { InstallHint } from '@/components/InstallHint'
import { MonthView } from '@/views/MonthView'
import { BusinessView } from '@/views/BusinessView'
import { LedgerView } from '@/views/LedgerView'
import { AheadView } from '@/views/AheadView'
import { GoalsView } from '@/views/GoalsView'
import { SettingsView } from '@/views/SettingsView'
import { EntryDialog } from '@/components/EntryDialog'
import { ConflictBar, SyncBadge } from '@/components/SyncBadge'
import { useCloudBook } from '@/lib/store'
import type { Entry, Goal } from '@/lib/types'
import { currentMonth, monthLabel } from '@/lib/finance'
import { configureMoney } from '@/lib/format'
import { DEFAULT_SETTINGS, type Settings } from '@/lib/settings'
import { accountLabel, type Account } from '@/lib/accounts'
import { BRAND } from '@/lib/brand'
import './style.css'

function App({
  account,
  token,
  settings,
  onChange,
  onAccountChange,
  onSwitchKind,
  onSignOut,
  onSessionLost,
  onResetAll,
  onDeleteAccount,
}: {
  account: Account
  token: string
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onAccountChange: (patch: Partial<Account> & { id: string }) => void
  onSwitchKind: (kind: Account['kind']) => void
  onSignOut: () => void
  onSessionLost: () => void
  onResetAll: () => void
  onDeleteAccount: (password?: string) => Promise<void>
}) {
  const store = useCloudBook({
    accountId: account.id,
    kind: account.kind,
    token,
    onSessionLost,
  })
  const { book } = store
  const business = account.kind === 'business'
  const [tab, setTab] = useState<Tab>(() => {
    // Restore the tab from the address, so a reload or the back button lands
    // where the reader was. Anything unknown falls back to the first view.
    const fromHash = window.location.hash.replace(/^#\/?/, '') as Tab
    const known: Tab[] = ['business', 'plain', 'ledger', 'ahead', 'goals', 'settings']
    return known.includes(fromHash) ? fromHash : business ? 'business' : 'plain'
  })

  function goTab(next: Tab) {
    setTab(next)
    if (window.location.hash !== `#/${next}`) {
      window.history.pushState(null, '', `#/${next}`)
    }
  }
  // the two "this month" views are the same slot for different account kinds
  const view: Tab = business
    ? tab === 'plain'
      ? 'business'
      : tab
    : tab === 'business'
      ? 'plain'
      : tab
  const [entryOpen, setEntryOpen] = useState(false)
  const [editing, setEditing] = useState<Entry | null>(null)
  // A date tapped in the ledger should land in the form, not be discarded.
  const [entryDate, setEntryDate] = useState<string | undefined>(undefined)

  configureMoney(settings.currency, settings.hideCents)

  useEffect(() => {
    const onPop = () => {
      const next = window.location.hash.replace(/^#\/?/, '') as Tab
      const known: Tab[] = ['business', 'plain', 'ledger', 'ahead', 'goals', 'settings']
      if (known.includes(next)) setTab(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const label = accountLabel(account, 'Our household')

  function openNew(date?: string) {
    setEntryDate(date)
    setEditing(null)
    setEntryOpen(true)
  }

  function openEdit(entry: Entry) {
    setEntryDate(undefined)
    setEditing(entry)
    setEntryOpen(true)
  }

  function saveGoal(goal: Goal) {
    const exists = book.goals.some((g) => g.id === goal.id)
    if (exists) store.updateGoal(goal)
    else store.addGoal(goal)
  }

  return (
    <div className="min-h-screen has-tabbar sm:pb-0">
      <Masthead
        book={book}
        tab={view}
        onTab={goTab}
        onNew={() => openNew()}
        household={label}
        business={business ? account.business?.name || label : null}
        account={account}
        onSignOut={onSignOut}
        theme={settings.theme}
        onTheme={(theme) => onChange({ theme })}
        sync={<SyncBadge status={store.status} onRetry={store.retry} />}
      />

      {store.conflict && (
        <ConflictBar
          onKeepMine={() => void store.resolveConflict('mine')}
          onKeepTheirs={() => void store.resolveConflict('theirs')}
        />
      )}

      <InstallHint />

      <main className="pb-2 sm:pb-0">
        {view === 'business' && business && (
          <BusinessView
            book={book}
            businessName={account.business?.name || label}
            targetMargin={account.business?.targetMargin ?? 20}
            onOpenEntry={() => openNew()}
            onGoAhead={() => goTab('ahead')}
            onBudgets={store.setBudgets}
          />
        )}
        {view === 'plain' && !business && (
          <MonthView
            book={book}
            onOpenEntry={() => openNew()}
            onGoAhead={() => goTab('ahead')}
            onGoGoals={() => goTab('goals')}
            onBudgets={store.setBudgets}
          />
        )}
        {view === 'ledger' && (
          <LedgerView book={book} business={business} onEdit={openEdit} onNew={openNew} />
        )}
        {view === 'ahead' && (
          <AheadView
            book={book}
            business={business}
            onFlex={store.setFlex}
            onSaveRecurring={(r) => {
              const exists = book.recurring.some((x) => x.id === r.id)
              if (exists) store.updateRecurring(r)
              else store.addRecurring(r)
            }}
            onRemoveRecurring={store.removeRecurring}
          />
        )}
        {view === 'goals' && (
          <GoalsView book={book} business={business} onSave={saveGoal} onRemove={store.removeGoal} />
        )}
        {view === 'settings' && (
          <SettingsView
            book={book}
            account={account}
            token={token}
            settings={settings}
            onChange={onChange}
            onAccountChange={onAccountChange}
            onSwitchKind={onSwitchKind}
            onSignOut={onSignOut}
            onCurrency={(currency) => onChange({ currency })}
            onSyncNow={store.flush}
            onDeleteAccount={onDeleteAccount}
            onResetBook={store.resetToEmpty}
            onLoadSample={store.loadSample}
            onRestore={(restored, restoredSettings) => {
              store.update(() => restored)
              if (restoredSettings) onChange(restoredSettings)
            }}
            onResetAll={() => {
              store.resetToEmpty()
              onResetAll()
            }}
          />
        )}
      </main>

      <footer className="border-t border-hair">
        <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[11.5px] text-faint sm:px-8">
          <p>
            {BRAND.name} ·{' '}
            {business ? 'a working ledger for one business.' : 'a planning ledger for one household.'}{' '}
            Saved to your account.
          </p>
          <div className="flex items-center gap-4">
            <span>Planning month · {monthLabel(currentMonth())}</span>
            <button
              type="button"
              onClick={() => goTab('settings')}
              className="focusable rounded-[2px] py-1 text-faint underline decoration-hair underline-offset-4 hover:text-ink hover:decoration-ink/30"
            >
              Settings & data
            </button>
          </div>
        </div>
      </footer>

      <TabBar tab={view} onTab={goTab} kind={account.kind} />

      <EntryDialog
        open={entryOpen}
        onOpenChange={setEntryOpen}
        initial={editing}
        defaultDate={entryDate}
        business={business}
        accountId={account.id}
        onSave={(entry) => {
          const exists = book.entries.some((e) => e.id === entry.id)
          if (exists) store.updateEntry(entry)
          else store.addEntry(entry)
        }}
        onDelete={store.removeEntry}
      />
    </div>
  )
}

export default App
export { DEFAULT_SETTINGS }
