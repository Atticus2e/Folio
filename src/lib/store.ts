/**
 * The book, kept in the cloud with a local cache.
 *
 * Opening the app shows the last copy from this device immediately, then asks
 * the server for the authoritative version. Edits are written locally at once
 * and pushed after a short pause, so typing never waits on the network.
 *
 * Every save names the revision it started from. If another device saved in
 * between, the server refuses the write and returns its copy; the app then asks
 * which one to keep instead of silently losing one.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Book, Entry, Goal, Recurring } from './types'
import { emptyBook, recurringAmountIn, seedBook, seedBusinessBook, uid } from './finance'
import type { AccountKind } from './accounts'
import { api, ApiError, type BookConflict } from './api'

const CACHE_PREFIX = 'folio.book.v1:'

export type SyncStatus = 'loading' | 'synced' | 'saving' | 'offline' | 'conflict'

interface Cache {
  book: Book
  revision: number
  /** true when the cache holds edits the server has not accepted yet */
  dirty: boolean
}

/**
 * A new book is deliberately empty. Sample figures are opt-in from Settings, so
 * nobody opens their own ledger and sees someone else's groceries.
 */
function freshBook(): Book {
  return emptyBook()
}

function readCache(accountId: string, kind: AccountKind): Cache {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${accountId}`)
    if (raw) {
      const parsed = JSON.parse(raw) as Cache
      if (parsed?.book?.version === 1 && Array.isArray(parsed.book.entries)) {
        return {
          book: parsed.book,
          revision: Number(parsed.revision) || 0,
          dirty: parsed.dirty === true,
        }
      }
    }
  } catch {
    /* fall through to a fresh book */
  }
  return { book: freshBook(), revision: 0, dirty: false }
}

function writeCache(accountId: string, cache: Cache) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${accountId}`, JSON.stringify(cache))
  } catch {
    /* the in-memory copy still works for this session */
  }
}

export function useCloudBook({
  accountId,
  kind,
  token,
  onSessionLost,
}: {
  accountId: string
  kind: AccountKind
  token: string
  onSessionLost: () => void
}) {
  const [cache, setCache] = useState<Cache>(() => readCache(accountId, kind))
  const [status, setStatus] = useState<SyncStatus>('loading')
  const [conflict, setConflict] = useState<BookConflict | null>(null)
  const [edition, setEdition] = useState(0)
  const revision = useRef(cache.revision)
  const dirty = useRef(cache.dirty)
  // The newest book, readable synchronously. `flush` used to close over the
  // render's `cache.book`, so a destructive action followed immediately by a
  // save pushed the OLD book — resetting appeared to do nothing.
  const latest = useRef<Book>(cache.book)
  /** Keeps the readable copy in step whenever the cached state is replaced. */
  const setCacheSafe = useCallback((next: Cache) => {
    latest.current = next.book
    setCache(next)
  }, [])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busy = useRef(false)
  const mounted = useRef(true)

  const book = cache.book

  const persistLocal = useCallback(
    (next: Book, rev: number, isDirty: boolean) => {
      revision.current = rev
      dirty.current = isDirty
      writeCache(accountId, { book: next, revision: rev, dirty: isDirty })
    },
    [accountId],
  )

  /* ---- pull the server copy once ---- */
  useEffect(() => {
    mounted.current = true
    let cancelled = false
    const local = readCache(accountId, kind)

    async function load() {
      setStatus('loading')
      try {
        const remote = await api.getBook(token)
        if (cancelled) return

        if (!remote.book) {
          // No cloud copy yet: upload what this device has.
          const pushed = await api.putBook(token, local.book, 0)
          if (cancelled) return
          revision.current = pushed.revision
          dirty.current = false
          setCacheSafe({ book: local.book, revision: pushed.revision, dirty: false })
          persistLocal(local.book, pushed.revision, false)
          setStatus('synced')
          return
        }

        if (local.dirty && local.revision === remote.revision) {
          // Unsynced edits from an earlier offline session: send them now.
          try {
            const pushed = await api.putBook(token, local.book, remote.revision)
            if (cancelled) return
            revision.current = pushed.revision
            dirty.current = false
            setCacheSafe({ book: local.book, revision: pushed.revision, dirty: false })
            persistLocal(local.book, pushed.revision, false)
            setStatus('synced')
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
              setConflict({ error: error.message, book: remote.book, revision: remote.revision, updatedAt: remote.updatedAt })
              setStatus('conflict')
            } else if (!cancelled) {
              setStatus('offline')
            }
          }
          return
        }

        if (local.dirty) {
          // Local edits and a changed server copy: let the reader decide.
          setConflict({ error: 'This book changed on another device.', book: remote.book, revision: remote.revision, updatedAt: remote.updatedAt })
          setStatus('conflict')
          return
        }

        revision.current = remote.revision
        dirty.current = false
        setCacheSafe({ book: remote.book, revision: remote.revision, dirty: false })
        persistLocal(remote.book, remote.revision, false)
        setStatus('synced')
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          onSessionLost()
          return
        }
        // Keep working from the cache; the next save retries.
        setStatus('offline')
      }
    }

    void load()
    return () => {
      cancelled = true
      mounted.current = false
    }
    // edition lets the reader retry after a conflict without remounting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, token, edition])

  const push = useCallback(
    async (next: Book) => {
      if (busy.current) return
      busy.current = true
      setStatus('saving')
      try {
        const saved = await api.putBook(token, next, revision.current)
        revision.current = saved.revision
        dirty.current = false
        persistLocal(next, saved.revision, false)
        if (mounted.current) setStatus('synced')
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          const payload = error.payload as BookConflict | null
          if (mounted.current) {
            setConflict(
              payload ?? { error: error.message, book: null, revision: revision.current, updatedAt: '' },
            )
            setStatus('conflict')
          }
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          onSessionLost()
          return
        }
        // Offline: keep the local copy flagged so the next visit retries.
        persistLocal(next, revision.current, true)
        if (mounted.current) setStatus('offline')
      } finally {
        busy.current = false
      }
    },
    [token, persistLocal, onSessionLost],
  )

  const schedule = useCallback(
    (next: Book) => {
      persistLocal(next, revision.current, true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        if (!mounted.current) return
        void push(next)
      }, 700)
    },
    [persistLocal, push],
  )

  /** Applies a change locally and queues the save. */
  const update = useCallback(
    (fn: (b: Book) => Book) => {
      setCache((current) => {
        const next = fn(current.book)
        latest.current = next
        queueMicrotask(() => schedule(next))
        return { book: next, revision: current.revision, dirty: true }
      })
    },
    [schedule],
  )

  /** Saves immediately, for destructive actions that should not be lost. */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    await push(latest.current)
  }, [push])

  const resolveConflict = useCallback(
    async (choice: 'mine' | 'theirs') => {
      const pending = conflict
      if (!pending) return
      setConflict(null)
      if (choice === 'theirs' && pending.book) {
        revision.current = pending.revision
        dirty.current = false
        setCacheSafe({ book: pending.book, revision: pending.revision, dirty: false })
        persistLocal(pending.book, pending.revision, false)
        setStatus('synced')
        return
      }
      // Keep this device's copy: write over the server's revision.
      revision.current = pending.revision
      setStatus('saving')
      await push(cache.book)
    },
    [conflict, cache.book, push, persistLocal],
  )

  useEffect(() => {
    const onHide = () => {
      if (!dirty.current) return
      // Best effort on tab close; the cache also holds the edit for next time.
      void api.putBook(token, cache.book, revision.current, true).catch(() => undefined)
    }
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  }, [token, cache.book])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  /* ---------- typed actions, unchanged shape from the local store ---------- */

  const addEntry = useCallback((entry: Omit<Entry, 'id'>) => update((b) => ({ ...b, entries: [...b.entries, { ...entry, id: uid() }] })), [update])
  /** Adds many lines at once — a whole statement — as a single save. */
  const addEntries = useCallback(
    (entries: Array<Omit<Entry, 'id'>>) =>
      update((b) => ({ ...b, entries: [...b.entries, ...entries.map((e) => ({ ...e, id: uid() }))] })),
    [update],
  )
  const updateEntry = useCallback((entry: Entry) => update((b) => ({ ...b, entries: b.entries.map((e) => (e.id === entry.id ? entry : e)) })), [update])
  const removeEntry = useCallback((id: string) => update((b) => ({ ...b, entries: b.entries.filter((e) => e.id !== id) })), [update])
  /**
   * Records a recurring bill as paid for a month: writes the real entry and
   * remembers the link, so the rule stops appearing as still-due.
   */
  const payRecurring = useCallback(
    (ruleId: string, month: string, date: string, amount?: number) => {
      const rule = latest.current.recurring.find((r) => r.id === ruleId)
      if (!rule) return
      const value = amount ?? recurringAmountIn(rule, month)
      const id = uid()
      update((b) => {
        if (b.payments?.some((p) => p.ruleId === ruleId && p.month === month)) return b
        return {
          ...b,
          entries: [
            ...b.entries,
            {
              id,
              date,
              description: rule.label,
              category: rule.category,
              amount: Math.abs(value),
              type: rule.type,
              ...(rule.cogs !== undefined ? { cogs: rule.cogs } : {}),
            },
          ],
          payments: [...(b.payments ?? []), { ruleId, month, entryId: id }],
        }
      })
    },
    [update],
  )

  /** Undoes a payment: removes its entry, and the bill returns to the plan. */
  const unpayRecurring = useCallback(
    (ruleId: string, month: string) => {
      update((b) => {
        const paid = b.payments?.find((p) => p.ruleId === ruleId && p.month === month)
        if (!paid) return b
        return {
          ...b,
          entries: b.entries.filter((e) => e.id !== paid.entryId),
          payments: (b.payments ?? []).filter((p) => !(p.ruleId === ruleId && p.month === month)),
        }
      })
    },
    [update],
  )

  const addRecurring = useCallback((item: Omit<Recurring, 'id'>) => update((b) => ({ ...b, recurring: [...b.recurring, { ...item, id: uid() }] })), [update])
  const updateRecurring = useCallback((item: Recurring) => update((b) => ({ ...b, recurring: b.recurring.map((r) => (r.id === item.id ? item : r)) })), [update])
  const removeRecurring = useCallback((id: string) => update((b) => ({ ...b, recurring: b.recurring.filter((r) => r.id !== id) })), [update])
  const addGoal = useCallback((goal: Omit<Goal, 'id'>) => update((b) => ({ ...b, goals: [...b.goals, { ...goal, id: uid() }] })), [update])
  const updateGoal = useCallback((goal: Goal) => update((b) => ({ ...b, goals: b.goals.map((g) => (g.id === goal.id ? goal : g)) })), [update])
  const removeGoal = useCallback((id: string) => update((b) => ({ ...b, goals: b.goals.filter((g) => g.id !== id) })), [update])
  const setBudgets = useCallback((budgets: Record<string, number>) => update((b) => ({ ...b, budgets })), [update])
  const setFlex = useCallback((incomeFlex: number) => update((b) => ({ ...b, incomeFlex })), [update])
  const setEntryCogs = useCallback(
    (id: string, cogs: number) =>
      update((b) => ({
        ...b,
        entries: b.entries.map((e) => (e.id === id ? { ...e, cogs: Math.max(0, cogs) } : e)),
      })),
    [update],
  )
  /** Replaces the book with an empty one. */
  const resetToEmpty = useCallback(() => {
    update(() => freshBook())
    setTimeout(() => void flush(), 0)
  }, [update, flush])

  /** Replaces the book with the sample figures, only when asked for. */
  const loadSample = useCallback(() => {
    update(() => (kind === 'business' ? seedBusinessBook() : seedBook()))
    setTimeout(() => void flush(), 0)
  }, [kind, update, flush])

  return {
    book,
    status,
    conflict,
    resolveConflict,
    retry: () => setEdition((n) => n + 1),
    flush,
    update,
    addEntry,
    addEntries,
    updateEntry,
    removeEntry,
    payRecurring,
    unpayRecurring,
    addRecurring,
    updateRecurring,
    removeRecurring,
    addGoal,
    updateGoal,
    removeGoal,
    setBudgets,
    setFlex,
    setEntryCogs,
    resetToEmpty,
    loadSample,
  }
}

export type Store = ReturnType<typeof useCloudBook>
