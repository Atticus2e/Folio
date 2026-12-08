import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Building2, Check, Cloud, Download, Home, History, LogOut, Moon, Sun, Table2, Upload, Landmark } from 'lucide-react'
import { Field, Input, SectionHead, Select } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CURRENCIES } from '@/lib/format'
import { THEMES, type Settings, type ThemeId } from '@/lib/settings'
import { money, monthLabel, summaryFor, todayISO } from '@/lib/finance'
import { BRAND } from '@/lib/brand'
import { downloadBackup, parseBackup } from '@/lib/backup'
import { looksLikeSampleBook } from '@/lib/finance'
import { downloadCsv } from '@/lib/csv'
import { ImportDialog } from '@/components/ImportDialog'
import { api, ApiError, type ServerBackup } from '@/lib/api'
import type { Book, Entry } from '@/lib/types'
import {
  BUSINESS_MODELS,
  accountLabel,
  initials,
  type Account,
  type AccountKind,
  type BusinessModel,
} from '@/lib/accounts'

export function SettingsView({
  book,
  account,
  token,
  settings,
  onChange,
  onAccountChange,
  onSwitchKind,
  onSignOut,
  onCurrency,
  onResetBook,
  onLoadSample,
  onResetAll,
  onRestore,
  onSyncNow,
  onDeleteAccount,
  onImportEntries,
  onBackupRestored,
}: {
  book: Book
  account: Account
  token: string
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  onAccountChange: (patch: Partial<Account> & { id: string }) => void
  onSwitchKind: (kind: AccountKind) => void
  onSignOut: () => void
  onCurrency: (code: string) => void
  onResetBook: () => void
  onLoadSample: () => void
  onResetAll: () => void
  onRestore: (book: Book, settings?: Settings) => void
  onSyncNow: () => Promise<void>
  /** Permanently removes the account and its book from the server. */
  onDeleteAccount: (password?: string) => Promise<void>
  /** Adds many lines at once, from a statement. */
  onImportEntries: (entries: Array<Omit<Entry, 'id'>>) => void
  /** Called after a checkpoint is put back, so the app can read the new book. */
  onBackupRestored: () => void
}) {
  const [confirmReset, setConfirmReset] = useState<'book' | 'sample' | 'all' | null>(null)
  // A hint only: an account created before samples became opt-in still holds
  // them, and the owner deserves to be told rather than guess.
  const sampleOnly = looksLikeSampleBook(book)
  const [restoreNote, setRestoreNote] = useState<{ ok: boolean; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [household, setHousehold] = useState(settings.household)
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null)
  // Checkpoints live on the server, so they are fetched when the list is opened
  // rather than on every visit to Settings.
  const [backupsOpen, setBackupsOpen] = useState(false)
  const [backups, setBackups] = useState<ServerBackup[] | null>(null)
  const [backupsBusy, setBackupsBusy] = useState(false)
  const [backupNote, setBackupNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)
  const sample = summaryFor(book, todayISO().slice(0, 7))

  async function loadBackups() {
    setBackupsBusy(true)
    setBackupNote(null)
    try {
      const result = await api.backups(token)
      setBackups(result.backups)
    } catch (err) {
      setBackupNote({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Could not read the backups.',
      })
    } finally {
      setBackupsBusy(false)
    }
  }

  async function restoreFromBackup(id: string) {
    setBackupsBusy(true)
    setBackupNote(null)
    try {
      const result = await api.restoreBackup(token, id)
      setConfirmRestore(null)
      setBackupNote({ ok: true, text: `${result.message} Loading it now…` })
      // The server replaced the book and moved its revision on; the simplest
      // honest way to pick that up is to read it back from the start.
      onBackupRestored()
    } catch (err) {
      setBackupNote({
        ok: false,
        text: err instanceof ApiError ? err.message : 'That restore did not go through.',
      })
      setBackupsBusy(false)
    }
  }

  const backupDate = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })

  const sampleText = (code: string) => {
    try {
      return new Intl.NumberFormat(CURRENCIES.find((c) => c.code === code)?.locale ?? 'en-US', {
        style: 'currency',
        currency: code,
        currencyDisplay: 'narrowSymbol',
        maximumFractionDigits: 0,
      }).format(sample.income)
    } catch {
      return `${code} ${Math.round(sample.income)}`
    }
  }

  const commitHousehold = () => {
    const value = household.trim() || (account.kind === 'business' ? account.name : 'Our household')
    onChange({ household: value })
    if (account.kind === 'business' && account.business && value !== account.business.name) {
      onAccountChange({ id: account.id, business: { ...account.business, name: value } })
    }
  }

  return (
    <div className="mx-auto max-w-[900px] px-4 pb-12 sm:px-8 sm:pb-16">
      <div className="border-b border-hair py-6">
        <h2 className="font-display text-[30px] leading-none font-medium tracking-[-0.02em]">Settings</h2>
        <p className="mt-1.5 text-[12.5px] text-ink-soft">
          How {BRAND.name} looks and writes your figures.
        </p>
      </div>

      <div className="flex flex-col gap-10 py-7">
        <AccountSection
          account={account}
          token={token}
          settings={settings}
          onAccountChange={onAccountChange}
          onSwitchKind={onSwitchKind}
          onSignOut={onSignOut}
          onSyncNow={onSyncNow}
          onDeleteAccount={onDeleteAccount}
        />

        <section>
          <SectionHead
            title={account.kind === 'business' ? 'Business name' : 'Household'}
            note="shown beside the masthead"
          />
          <div className="mt-4 max-w-[360px]">
            <label htmlFor="household-name" className="text-[11.5px] text-faint">
              Name of this book
            </label>
            <input
              id="household-name"
              value={household}
              onChange={(e) => setHousehold(e.target.value.slice(0, 40))}
              onBlur={commitHousehold}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitHousehold()
                  e.currentTarget.blur()
                }
              }}
              placeholder={account.kind === 'business' ? 'Studio Alder' : 'Our household'}
              className="mt-1 h-9 w-full rounded-[3px] border border-input bg-card px-2.5 text-[13px] text-ink outline-none focus-visible:border-pine focus-visible:ring-2 focus-visible:ring-pine/15"
            />
            <p className="mt-1.5 text-[11px] text-faint">
              Shown on the masthead. Saved when you press Enter or click away.
            </p>
          </div>
        </section>

        <section>
          <SectionHead title="Style" note="changes type, shape and paper" />
          {[
            { key: 'light', label: 'Light', list: THEMES.filter((t) => !t.dark) },
            { key: 'dark', label: 'Dark', list: THEMES.filter((t) => t.dark) },
          ].map((group) => (
            <div key={group.key} className="mt-4">
              <p className="label text-[10.5px] tracking-[0.08em] text-faint uppercase">
                {group.label}
              </p>
              <div
                role="radiogroup"
                aria-label={`${group.label} styles`}
                className="mt-2 grid gap-2 sm:grid-cols-2"
              >
                {group.list.map((theme) => {
                  const selected = settings.theme === theme.id
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChange({ theme: theme.id })}
                      className={`style-card focusable group flex items-center gap-3 p-2 text-left ${
                        selected ? 'is-selected' : ''
                      }`}
                    >
                      <span
                        className="style-swatch shrink-0"
                        style={{
                          background: theme.sample.paper,
                          color: theme.sample.ink,
                          borderColor: `color-mix(in oklab, ${theme.sample.ink} 16%, transparent)`,
                          borderRadius: theme.preview?.radius ?? 2,
                        }}
                        aria-hidden="true"
                      >
                        <span className="flex flex-col items-center gap-1">
                          <span
                            className="num text-[10.5px] leading-none"
                            style={{ color: theme.sample.accent }}
                          >
                            1,240
                          </span>
                          <span
                            className="h-[2px] w-4"
                            style={{
                              background: theme.sample.accent,
                              opacity: 0.85,
                              borderRadius: theme.preview?.radius ?? 2,
                            }}
                          />
                        </span>
                      </span>

                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="truncate text-[13px] text-ink"
                            style={{
                              fontFamily: theme.sample.display,
                              fontWeight: theme.preview?.fontWeight ?? 500,
                              letterSpacing: theme.preview?.tracking ?? '-0.02em',
                            }}
                          >
                            {theme.name}
                          </span>
                          {selected && <Check className="size-3 shrink-0 text-pine" />}
                        </span>
                        <span className="mt-0.5 truncate text-[11px] text-faint">{theme.blurb}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <p className="mt-3 text-[11px] text-faint">
            Saved in this browser. The button beside the masthead also cycles them.
          </p>
        </section>

        <section>
          <SectionHead title="Currency & format" />
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="currency" className="text-[11.5px] text-faint">
                Display currency
              </label>
              <select
                id="currency"
                value={settings.currency}
                onChange={(e) => setPendingCurrency(e.target.value)}
                className="mt-1 h-9 w-full rounded-[3px] border border-input bg-card px-2.5 text-[13px] text-ink outline-none focus-visible:border-pine focus-visible:ring-2 focus-visible:ring-pine/15"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                    {c.note ? ` (${c.note})` : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-faint">
                This month: <span className="num text-ink-soft">{money(sample.income)}</span> in,{' '}
                <span className="num text-ink-soft">{money(sample.spent)}</span> out.
              </p>
            </div>

            <div>
              <span className="text-[11.5px] text-faint">Formatting</span>
              <label className="mt-1 flex h-9 cursor-pointer items-center justify-between rounded-[3px] border border-hair bg-card px-2.5">
                <span className="text-[12.5px] text-ink">Hide cents in totals</span>
                <input
                  type="checkbox"
                  checked={settings.hideCents}
                  onChange={(e) => onChange({ hideCents: e.target.checked })}
                  className="size-4 accent-[var(--db-pine)]"
                />
              </label>
              <p className="mt-1.5 text-[11px] text-faint">
                Ledger lines still show exact amounts.
              </p>
            </div>
          </div>
        </section>

        <section>
          <SectionHead title="Comfort" />
          <label className="mt-3 flex cursor-pointer items-center justify-between gap-4 rounded-[3px] border border-hair bg-card px-3 py-2.5">
            <span>
              <span className="block text-[12.5px] text-ink">Reduce motion</span>
              <span className="block text-[11px] text-faint">
                Turns off page and chart animation.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => onChange({ reduceMotion: e.target.checked })}
              className="size-4 shrink-0 accent-[var(--db-pine)]"
            />
          </label>
        </section>

        <section>
          <SectionHead title="Your data" note="saved online, with a copy here" />
          {sampleOnly && (
            <p
              role="status"
              className="mt-2 rounded-[4px] border border-hair bg-card px-3 py-2.5 text-[11.5px] leading-snug text-ink-soft"
            >
              These figures look like the example ones. Nothing here is yours yet — use{' '}
              <span className="text-ink">Clear book</span> below to start from nothing.
            </p>
          )}
          <div className="panel mt-3 flex flex-col divide-y divide-hair rounded-[3px] border border-hair bg-card">
            <Row
              title="Export everything"
              body={`One file: ${book.entries.length} lines, ${book.recurring.length} rules, ${book.goals.length} goals, plus account and style.`}
              action={
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() =>
                    downloadBackup(book, settings, {
                      name: account.name,
                      kind: account.kind,
                      business: account.business,
                    })
                  }
                >
                  <Download className="size-3.5" />
                  Export
                </Button>
              }
            />
            <Row
              title="Import a bank statement"
              body="Choose the CSV your bank exports. Lines already in the book are skipped."
              action={
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() => setImportOpen(true)}
                >
                  <Landmark className="size-3.5" />
                  Import
                </Button>
              }
            />
            <Row
              title="Restore from a copy"
              body="Replaces this book. A file exported here also restores the account's name and business."
              action={
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() => {
                    setRestoreNote(null)
                    fileInput.current?.click()
                  }}
                >
                  <Upload className="size-3.5" />
                  Restore
                </Button>
              }
            />
            <Row
              title="Backups"
              body="Automatic checkpoints kept on the server. One is taken the first time the book changes, then every few hours."
              action={
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() => {
                    setBackupsOpen((open) => !open)
                    setConfirmRestore(null)
                    if (!backups) void loadBackups()
                  }}
                >
                  <History className="size-3.5" />
                  {backupsOpen ? 'Hide' : 'View'}
                </Button>
              }
            />
            <Row
              title="Start the book over"
              body="Removes every line, budget, rule and goal. The account stays."
              action={
                <Button variant="outline" className="shrink-0" onClick={() => setConfirmReset('book')}>
                  Clear book
                </Button>
              }
            />
            <Row
              title="Spreadsheet (CSV)"
              body={`Opens in Excel, Numbers or Sheets. ${book.entries.length} lines, one row each.`}
              action={
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() => downloadCsv(book, account.business?.name ?? account.name)}
                >
                  <Table2 className="size-3.5" />
                  CSV
                </Button>
              }
            />
            <Row
              title="Fill with sample figures"
              body="Two example months, to see how the views read. Replaces what is here."
              action={
                <Button variant="outline" className="shrink-0" onClick={() => setConfirmReset('sample')}>
                  Load samples
                </Button>
              }
            />
            <Row
              title="Reset everything"
              body="Book, style, currency and name return to their defaults."
              action={
                <Button
                  variant="outline"
                  className="shrink-0 text-brick hover:bg-brick/10 hover:text-brick"
                  onClick={() => setConfirmReset('all')}
                >
                  Reset all
                </Button>
              }
            />
          </div>
          {backupsOpen && (
            <div className="mt-2 rounded-[3px] border border-hair bg-card">
              <div className="flex items-baseline justify-between border-b border-hair px-3 py-2">
                <p className="text-[10.5px] tracking-[0.08em] text-faint uppercase">Checkpoints</p>
                <button
                  type="button"
                  onClick={() => void loadBackups()}
                  disabled={backupsBusy}
                  className="focusable text-[11px] text-faint underline decoration-hair underline-offset-4 hover:text-ink disabled:opacity-50"
                >
                  {backupsBusy ? 'Reading…' : 'Refresh'}
                </button>
              </div>

              {backups && backups.length === 0 && (
                <p className="px-3 py-3 text-[11.5px] leading-snug text-ink-soft">
                  Nothing yet. A checkpoint is saved the first time this book changes, then a few
                  times a day after that.
                </p>
              )}

              {backups?.map((backup) => (
                <div
                  key={backup.id}
                  className="flex items-center gap-2 border-b border-hair/60 px-3 py-2 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="num text-[12.5px] text-ink">{backupDate(backup.createdAt)}</p>
                    <p className="text-[10.5px] text-faint">
                      {backup.reason === 'before-restore' ? 'Just before a restore' : 'Automatic'} ·{' '}
                      {Math.max(1, Math.round(backup.bytes / 1024))} KB
                    </p>
                  </div>
                  {confirmRestore === backup.id ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void restoreFromBackup(backup.id)}
                        disabled={backupsBusy}
                        className="focusable rounded-[2px] bg-pine px-1.5 py-1 text-[10.5px] text-primary-foreground disabled:opacity-60"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestore(null)}
                        className="focusable rounded-[2px] border border-hair px-1.5 py-1 text-[10.5px] text-faint hover:text-ink"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRestore(backup.id)
                        setBackupNote(null)
                      }}
                      className="focusable shrink-0 rounded-[2px] border border-hair px-2 py-1 text-[10.5px] text-ink hover:border-ink/30"
                    >
                      Restore
                    </button>
                  )}
                </div>
              ))}

              {backupNote && (
                <p
                  role="status"
                  className={`px-3 py-2 text-[11px] leading-snug ${backupNote.ok ? 'text-pine' : 'text-brick'}`}
                >
                  {backupNote.text}
                </p>
              )}

              <p className="px-3 pb-2.5 pt-1 text-[10.5px] leading-snug text-faint">
                Replacing puts the book back as it was at that point. A copy of the current book is
                taken first, so this can be undone the same way.
              </p>
            </div>
          )}
          {restoreNote ? (
            <p
              role="status"
              className={`mt-2 flex items-start gap-1.5 text-[11px] ${
                restoreNote.ok ? 'text-pine' : 'text-brick'
              }`}
            >
              {restoreNote.ok ? (
                <Check className="mt-px size-3 shrink-0" />
              ) : (
                <AlertTriangle className="mt-px size-3 shrink-0" />
              )}
              {restoreNote.text}
            </p>
          ) : (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-faint">
              <AlertTriangle className="mt-px size-3 shrink-0" />
              Clearing browser data is safe: your book is on the server. The export
              file opens in any text editor and needs no account.
            </p>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              if (file.size > 4_000_000) {
                setRestoreNote({
                  ok: false,
                  text: `That file is too large to be a ${BRAND.name} backup.`,
                })
                return
              }
              const result = parseBackup(await file.text())
              if (!result.ok) {
                setRestoreNote({ ok: false, text: result.error })
                return
              }
              if (result.account) {
                onAccountChange({
                  id: account.id,
                  name: result.account.name,
                  kind: result.account.kind,
                  business: result.account.business,
                })
              }
              onRestore(result.book, result.settings)
              setRestoreNote({
                ok: true,
                text: `Restored ${result.book.entries.length} ${
                  result.book.entries.length === 1 ? 'line' : 'lines'
                } from ${file.name}.`,
              })
            }}
          />
        </section>

        <section className="border-t border-hair pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[11.5px] text-faint">
              {BRAND.name} · planning month {monthLabel(todayISO().slice(0, 7))} · version 1
            </p>
            <span className="text-[11px] text-faint">
              Opened {monthLabel(book.openingMonth)} with {money(book.openingBalance)}
            </span>
          </div>
        </section>
      </div>

      <Dialog open={pendingCurrency !== null} onOpenChange={(o) => !o && setPendingCurrency(null)}>
        <DialogContent className="panel-dialog max-w-[470px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
          <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
            <DialogTitle className="font-display text-[21px] font-medium">
              Show figures in {pendingCurrency}?
            </DialogTitle>
            <DialogDescription>
              Your entries keep their numbers. Only how they are displayed changes.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5 px-5 py-4 text-[12.5px] text-ink-soft">
            <p>
              This book was written in <span className="text-ink">{settings.currency}</span>. Switching
              the display to <span className="text-ink">{pendingCurrency}</span> labels the same numbers
              as {pendingCurrency} — it does not convert them, because {BRAND.name} has no exchange
              rate it can trust.
            </p>
            <div className="rounded-[3px] border border-hair bg-paper px-3.5 py-3">
              <div className="text-[11px] text-faint">Example — this month's money in</div>
              <div className="num mt-1 flex items-center gap-2 text-[15px] text-ink">
                <span>{money(sample.income)}</span>
                <span className="text-faint">→</span>
                <span className="font-medium">{sampleText(pendingCurrency ?? settings.currency)}</span>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-[3px] bg-ochre/10 px-3 py-2.5 text-[11.5px] text-ochre">
              <AlertTriangle className="mt-px size-3.5 shrink-0" />
              <span>
                If these figures are really in another currency, reset the book instead so nothing is
                mislabelled. You can do that under “Your data”.
              </span>
            </div>
          </div>
          <DialogFooter className="m-0 flex items-center justify-end gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
            <Button variant="ghost" onClick={() => setPendingCurrency(null)}>Cancel</Button>
            <Button
              className="bg-pine text-primary-foreground hover:bg-pine-soft"
              onClick={() => {
                if (pendingCurrency) onCurrency(pendingCurrency)
                setPendingCurrency(null)
              }}
            >
              Use {pendingCurrency}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmReset !== null} onOpenChange={(o) => !o && setConfirmReset(null)}>
        <DialogContent className="panel-dialog max-w-[420px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
          <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
            <DialogTitle className="font-display text-[21px] font-medium">
              {confirmReset === 'all'
                ? 'Reset everything?'
                : confirmReset === 'sample'
                  ? 'Replace this book with sample figures?'
                  : 'Clear this book?'}
            </DialogTitle>
            <DialogDescription>
              {confirmReset === 'all'
                ? 'The book is emptied, and appearance and currency return to their defaults. This cannot be undone.'
                : confirmReset === 'sample'
                  ? 'Every line, rule, goal and budget here is replaced by the example figures. This cannot be undone.'
                  : 'Every line, rule, goal and budget here is removed. Your account and settings stay. This cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="m-0 flex items-center justify-end gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
            <Button variant="ghost" onClick={() => setConfirmReset(null)}>
              {confirmReset === 'book' ? 'Keep my book' : 'Cancel'}
            </Button>
            <Button
              className="bg-brick text-white hover:bg-brick/85"
              onClick={() => {
                if (confirmReset === 'all') onResetAll()
                else if (confirmReset === 'sample') onLoadSample()
                else onResetBook()
                setConfirmReset(null)
              }}
            >
              {confirmReset === 'all'
                ? 'Reset everything'
                : confirmReset === 'sample'
                  ? 'Load samples'
                  : 'Clear book'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        book={book}
        business={account.kind === 'business'}
        onImport={(entries) => {
          onImportEntries(entries)
          setImportOpen(false)
        }}
      />
    </div>
  )
}

function AccountSection({
  account,
  token,
  settings,
  onAccountChange,
  onSwitchKind,
  onSignOut,
  onSyncNow,
  onDeleteAccount,
}: {
  account: Account
  token: string
  settings: Settings
  onAccountChange: (patch: Partial<Account> & { id: string }) => void
  onSwitchKind: (kind: AccountKind) => void
  onSignOut: () => void
  onSyncNow: () => Promise<void>
  onDeleteAccount: (password?: string) => Promise<void>
}) {
  const business = account.kind === 'business'
  const [margin, setMargin] = useState(String(account.business?.targetMargin ?? 20))
  const [confirmKind, setConfirmKind] = useState<AccountKind | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncNote, setSyncNote] = useState<string | null>(null)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordNote, setPasswordNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteNote, setDeleteNote] = useState<string | null>(null)

  async function syncNow() {
    setSyncing(true)
    setSyncNote(null)
    try {
      await onSyncNow()
      setSyncNote('Saved to your account.')
    } catch {
      setSyncNote('Could not reach the server. Your figures are kept on this device.')
    } finally {
      setSyncing(false)
    }
  }

  async function savePassword() {
    setPasswordBusy(true)
    setPasswordNote(null)
    try {
      await api.changePassword(token, currentPassword, newPassword)
      setPasswordNote({ ok: true, text: 'Password changed. Other devices were signed out.' })
      setCurrentPassword('')
      setNewPassword('')
    } catch (error) {
      setPasswordNote({
        ok: false,
        text: error instanceof ApiError ? error.message : 'Could not change the password.',
      })
    } finally {
      setPasswordBusy(false)
    }
  }

  function commitBusiness(patch: Partial<NonNullable<Account['business']>>) {
    if (!account.business) return
    onAccountChange({ id: account.id, business: { ...account.business, ...patch } })
  }

  function commitMargin() {
    const value = Math.min(90, Math.max(0, Number(margin) || 0))
    setMargin(String(value))
    if (account.business && value !== account.business.targetMargin) {
      commitBusiness({ targetMargin: value })
    }
  }

  return (
    <section>
      <SectionHead title="Account" note="saved online" />

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[4px] border border-hair bg-card px-3.5 py-3">
        {account.avatarUrl ? (
          <img
            src={account.avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="size-9 rounded-full border border-hair object-cover"
          />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-full bg-paper-deep text-[12px] font-medium text-ink-soft">
            {initials(account.business?.name || account.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-ink">{account.business?.name || account.name}</p>
          <p className="truncate text-[11px] text-faint">
            {account.email} · {business ? 'Business' : 'Personal'}
            {account.provider === 'google' ? ' · Google sign-in' : ' · Email sign-in'}
          </p>
        </div>
        <Button variant="outline" className="shrink-0 gap-1.5" onClick={onSignOut}>
          <LogOut className="size-3.5" />
          Sign out
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
        <span className="flex items-center gap-1.5">
          <Cloud className="size-3.5 text-pine/70" />
          Your book is stored on the Folio server and copied to this device.
        </span>
        <button
          type="button"
          onClick={() => void syncNow()}
          disabled={syncing}
          className="focusable text-pine underline decoration-hair underline-offset-4 hover:decoration-pine/40 disabled:opacity-60"
        >
          {syncing ? 'Saving…' : 'Save now'}
        </button>
        {syncNote && <span role="status">{syncNote}</span>}
      </div>

      <div className="mt-5">
        <p className="text-[11.5px] text-faint">What is this book for?</p>
        <div role="radiogroup" aria-label="Account type" className="mt-2 grid gap-2 sm:grid-cols-2">
          {(
            [
              {
                kind: 'personal' as const,
                icon: <Home className="size-3.5" />,
                title: 'Personal',
                body: 'Household spending, budgets and savings goals.',
              },
              {
                kind: 'business' as const,
                icon: <Building2 className="size-3.5" />,
                title: 'Business',
                body: 'Revenue, cost of sales, margin and owner draws.',
              },
            ] as const
          ).map((option) => {
            const selected = account.kind === option.kind
            return (
              <button
                key={option.kind}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  if (selected) return
                  setConfirmKind(option.kind)
                }}
                className={`focusable flex items-start gap-2.5 rounded-[4px] border px-3 py-2.5 text-left transition-colors ${
                  selected ? 'border-pine bg-paper-deep' : 'border-hair hover:border-ink/25'
                }`}
              >
                <span className={`mt-0.5 ${selected ? 'text-pine' : 'text-faint'}`}>{option.icon}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[12.5px] text-ink">
                    {option.title}
                    {selected && <Check className="size-3 text-pine" />}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-faint">
                    {option.body}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {business && account.business && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11.5px] text-faint">How the business earns</p>
            <Select
              aria-label="Business model"
              value={account.business.model}
              onChange={(e) => commitBusiness({ model: e.target.value as BusinessModel })}
              className="mt-1"
            >
              {BUSINESS_MODELS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label} — {m.hint}
                </option>
              ))}
            </Select>
          </div>
          <Field label="Target net margin" hint="percent of revenue" htmlFor="set-margin">
            <div className="flex items-center gap-2">
              <Input
                id="set-margin"
                inputMode="numeric"
                value={margin}
                onChange={(e) => setMargin(e.target.value.replace(/[^\d.]/g, ''))}
                onBlur={commitMargin}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitMargin()
                    e.currentTarget.blur()
                  }
                }}
                className="w-20 num"
              />
              <span className="text-[12px] text-faint">%</span>
              <span className="ml-auto text-right text-[10.5px] leading-snug text-faint">
                Suggests a safe owner draw.
              </span>
            </div>
          </Field>
          <label className="flex items-start gap-2.5 rounded-[4px] border border-hair px-3 py-2.5 sm:col-span-2">
            <input
              type="checkbox"
              checked={account.business.tracksCogs}
              onChange={(e) => commitBusiness({ tracksCogs: e.target.checked })}
              className="mt-[3px] size-3.5 accent-[var(--db-pine)]"
            />
            <span>
              <span className="block text-[12px] text-ink">Track cost of sales</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-faint">
                Adds a direct-cost field to revenue lines, so gross margin reflects real costs.
              </span>
            </span>
          </label>
        </div>
      )}

      {account.provider === 'email' && (
        <div className="mt-4">
          {!passwordOpen ? (
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="focusable text-[11.5px] text-pine underline decoration-hair underline-offset-4 hover:decoration-pine/40"
            >
              Change password
            </button>
          ) : (
            <div className="max-w-[380px] rounded-[4px] border border-hair bg-card p-3.5">
              <div className="grid gap-2.5">
                <Field label="Current password" htmlFor="pw-current">
                  <Input
                    id="pw-current"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                </Field>
                <Field label="New password" hint="8 characters or more" htmlFor="pw-new">
                  <Input
                    id="pw-new"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
              {passwordNote && (
                <p
                  role="status"
                  className={`mt-2 text-[11px] ${passwordNote.ok ? 'text-pine' : 'text-brick'}`}
                >
                  {passwordNote.text}
                </p>
              )}
              <div className="mt-3 flex items-center gap-2">
                <Button
                  onClick={() => void savePassword()}
                  disabled={passwordBusy || newPassword.length < 8}
                  className="h-8 rounded-[3px] bg-pine px-3 text-[12px] text-primary-foreground hover:bg-pine-soft"
                >
                  {passwordBusy ? 'Saving…' : 'Change password'}
                </Button>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-[12px]"
                  onClick={() => {
                    setPasswordOpen(false)
                    setPasswordNote(null)
                    setCurrentPassword('')
                    setNewPassword('')
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-hair pt-3">
        <button
          type="button"
          onClick={() => {
            setDeleteNote(null)
            setDeletePassword('')
            setDeleteOpen(true)
          }}
          className="focusable text-[11.5px] text-brick underline decoration-brick/25 underline-offset-4 hover:decoration-brick/60"
        >
          Delete this account
        </button>
        <p className="mt-1 text-[10.5px] leading-snug text-faint">
          Removes the account and its book from the server, on every device.
        </p>
      </div>

      <Dialog open={deleteOpen} onOpenChange={(o) => !o && setDeleteOpen(false)}>
        <DialogContent className="panel-dialog max-w-[430px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
          <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
            <DialogTitle className="font-display text-[21px] font-medium">
              Delete this account?
            </DialogTitle>
            <DialogDescription>
              The book, its lines and every signed-in device are removed. Export a
              copy first if you might want the figures again. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4">
            {account.provider === 'email' ? (
              <Field label="Confirm your password" htmlFor="delete-password">
                <Input
                  id="delete-password"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  autoComplete="current-password"
                />
              </Field>
            ) : (
              <p className="text-[12px] text-ink-soft">
                This account signs in with Google, so no password is needed.
              </p>
            )}
            {deleteNote && (
              <p role="alert" className="mt-2 text-[11px] text-brick">
                {deleteNote}
              </p>
            )}
          </div>
          <DialogFooter className="m-0 flex items-center justify-end gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Keep my account
            </Button>
            <Button
              className="bg-brick text-white hover:bg-brick/85"
              disabled={deleteBusy || (account.provider === 'email' && !deletePassword)}
              onClick={async () => {
                setDeleteBusy(true)
                setDeleteNote(null)
                try {
                  await onDeleteAccount(
                    account.provider === 'email' ? deletePassword : undefined,
                  )
                  setDeleteOpen(false)
                } catch (error) {
                  setDeleteNote(
                    error instanceof ApiError
                      ? error.message
                      : 'The account could not be deleted. Try again.',
                  )
                } finally {
                  setDeleteBusy(false)
                }
              }}
            >
              {deleteBusy ? 'Deleting…' : 'Delete account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmKind !== null} onOpenChange={(o) => !o && setConfirmKind(null)}>
        <DialogContent className="panel-dialog max-w-[430px] gap-0 overflow-hidden rounded-[6px] border border-hair bg-card p-0 ring-0">
          <DialogHeader className="border-b border-hair px-5 pb-3.5 pt-4">
            <DialogTitle className="font-display text-[21px] font-medium">
              {confirmKind === 'business' ? 'Switch to a business book?' : 'Switch to a personal book?'}
            </DialogTitle>
            <DialogDescription>
              {confirmKind === 'business'
                ? 'Read as revenue, cost of sales and drawings. Existing figures stay put.'
                : 'Read as household income and spending. Existing figures stay put.'}
            </DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4 text-[12px] text-ink-soft">
            {confirmKind === 'business'
              ? 'Sample figures may look unusual until you replace them with your own.'
              : 'Business categories stay on their lines.'}
          </div>
          <DialogFooter className="m-0 flex items-center justify-end gap-2 border-t border-hair bg-paper px-5 py-3 sm:flex-row">
            <Button variant="ghost" onClick={() => setConfirmKind(null)}>
              Keep {business ? 'business' : 'personal'}
            </Button>
            <Button
              className="bg-pine text-primary-foreground hover:bg-pine-soft"
              onClick={() => {
                if (confirmKind) onSwitchKind(confirmKind)
                setConfirmKind(null)
              }}
            >
              Use {confirmKind === 'business' ? 'business' : 'personal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="mt-3 text-[11px] text-faint">
        Display name · {settings.household || account.name}
      </p>
    </section>
  )
}

function Row({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
      <div className="min-w-[200px] flex-1">
        <p className="text-[12.5px] text-ink">{title}</p>
        <p className="mt-0.5 max-w-[52ch] text-[11.5px] leading-relaxed text-faint">{body}</p>
      </div>
      {action}
    </div>
  )
}

export function ThemeShortcut({
  theme,
  onTheme,
}: {
  theme: ThemeId
  onTheme: (t: ThemeId) => void
}) {
  const order: ThemeId[] = ['ledger', 'almanac', 'afterhours', 'console', 'daylight', 'ember']
  const next = order[(order.indexOf(theme) + 1) % order.length]
  const label = THEMES.find((t) => t.id === next)?.name
  return (
    <button
      type="button"
      onClick={() => onTheme(next)}
      aria-label={`Switch to the ${label} style`}
      title={`Switch to ${label}`}
      className="focusable flex size-8 shrink-0 items-center justify-center rounded-[3px] border border-hair text-faint transition-colors hover:border-ink/30 hover:text-ink"
    >
      {THEMES.find((t) => t.id === theme)?.dark ? (
        <Sun className="size-3.5" />
      ) : (
        <Moon className="size-3.5" />
      )}
    </button>
  )
}
