import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Onboarding, type GoogleProfile, type OnboardingResult } from '@/components/Onboarding'
import { ResetPasswordPage } from '@/components/ResetPassword'
import { registerOfflineShell } from '@/lib/offline'
import { currencyForCountry, currencyForLocale } from '@/lib/currencyGuess'
import { CURRENCIES } from '@/lib/format'
import { InstallHint } from '@/components/InstallHint'
import {
  DEFAULT_SETTINGS,
  applySettingsToDocument,
  loadSettings,
  saveSettings,
  type Settings,
} from '@/lib/settings'
import { configureMoney } from '@/lib/format'
import { accountLabel, decodeGoogleCredential, type Account } from '@/lib/accounts'
import {
  api,
  ApiError,
  cachedAccount,
  clearSession,
  saveSession,
  sessionToken,
} from '@/lib/api'

/**
 * `#/reset?code=…` is the link in the reset email. It is read from the address
 * before anything else, because the reader has no session yet — that is the
 * whole reason they are here.
 */
function readResetCode(): string {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (!hash.startsWith('reset')) return ''
  const query = hash.slice(hash.indexOf('?'))
  return new URLSearchParams(query).get('code') ?? ''
}

function Root() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [resetCode, setResetCode] = useState(readResetCode)
  // the last signed-in account, so the book paints before /api/me answers
  const [account, setAccount] = useState<Account | null>(cachedAccount)
  const [token, setToken] = useState<string>(sessionToken)
  const [checking, setChecking] = useState(() => Boolean(sessionToken()))
  const [pendingGoogle, setPendingGoogle] = useState<GoogleProfile | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    saveSettings(settings)
    applySettingsToDocument(settings)
    configureMoney(settings.currency, settings.hideCents)
  }, [settings])

  useEffect(() => {
    const onHash = () => setResetCode(readResetCode())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // paint the saved theme before the first complete frame
  useState(() => applySettingsToDocument(settings))

  /**
   * Suggest a starting currency from where the visitor is, once, and only for a
   * reader who has never chosen one. The server knows the country from
   * Cloudflare; the browser's own locale is the fallback for local development
   * and for a network whose country is missing.
   *
   * Deliberately not a permission prompt: nothing is asked of the reader, and a
   * wrong guess is fixed by picking from the list, which sets `currencyChosen`.
   */
  useEffect(() => {
    if (settings.currencyChosen) return
    // A saved book already has a currency the reader has been living with.
    if (settings.currency !== DEFAULT_SETTINGS.currency) return
    let cancelled = false

    const adopt = (code: string | null) => {
      if (cancelled || !code) return
      if (!CURRENCIES.some((c) => c.code === code)) return
      setSettings((current) =>
        current.currencyChosen || current.currency !== DEFAULT_SETTINGS.currency
          ? current
          : { ...current, currency: code },
      )
    }

    // The server knows the country from Cloudflare, which is a better signal
    // than the browser's language. Only fall back to the locale when the
    // request fails or the country has no currency of its own.
    api
      .config()
      .then((cfg) => {
        const fromCountry = currencyForCountry(cfg.country)
        if (fromCountry) return adopt(fromCountry)
        return adopt(currencyForLocale(navigator.language || 'en-US', CURRENCIES.map((c) => c.code)))
      })
      .catch(() => {
        // Offline or blocked: the locale is all that is left.
        adopt(currencyForLocale(navigator.language || 'en-US', CURRENCIES.map((c) => c.code)))
      })

    return () => {
      cancelled = true
    }
    // Runs once; the guard inside stops it from fighting a later choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Forget the session locally. Used on sign-out and on an expired token. */
  function leave(message: string | null = null) {
    clearSession()
    setToken('')
    setAccount(null)
    setBusy(false)
    setError(message)
    setChecking(false)
    setPendingGoogle(null)
    setSettings((s) => ({
      ...DEFAULT_SETTINGS,
      theme: s.theme,
      currency: s.currency,
      reduceMotion: s.reduceMotion,
    }))
  }

  // Confirm a cached session before showing the book, so a revoked token lands
  // on sign-in instead of a read-only app.
  useEffect(() => {
    let cancelled = false
    const existing = sessionToken()
    if (!existing) {
      setChecking(false)
      return
    }
    api
      .me(existing)
      .then((result) => {
        if (cancelled) return
        saveSession(existing, result.account)
        setAccount(result.account)
        setToken(existing)
        setSettings((s) => ({ ...s, household: accountLabel(result.account, s.household) }))
        setChecking(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401) {
          leave('Your session expired. Sign in again.')
        } else {
          // Offline: trust the cached account and let the book sync later.
          setChecking(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  function enter(session: { token: string; account: Account }) {
    saveSession(session.token, session.account)
    setToken(session.token)
    setAccount(session.account)
    setSettings((s) => ({ ...s, household: accountLabel(session.account, s.household) }))
    setPendingGoogle(null)
    setError(null)
    setBusy(false)
    setChecking(false)
  }

  async function handleCreate(result: OnboardingResult) {
    setBusy(true)
    setError(null)
    try {
      if (result.provider === 'google') {
        if (!result.google) throw new Error('missing google profile')
        const session = await api.google(result.google.credential ?? '', {
          kind: result.kind,
          business: result.business,
        })
        enter(session)
      } else {
        const session = await api.signUp({
          name: result.name,
          email: result.email,
          password: result.password,
          kind: result.kind,
          business: result.business,
        })
        enter(session)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the account. Try again.')
      setBusy(false)
    }
  }

  async function handleSignIn(email: string, password: string) {
    setBusy(true)
    setError(null)
    try {
      const session = await api.signIn(email, password)
      enter(session)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in. Try again.')
      setBusy(false)
    }
  }

  function handleGoogleCredential(credential: string) {
    const profile = decodeGoogleCredential(credential)
    if (!profile) {
      setError('Google sign-in could not be read. Try again, or use email.')
      return
    }
    // The server verifies the token; the decoded profile is only for the form.
    setError(null)
    setPendingGoogle({ ...profile, credential })
  }

  async function signOut() {
    const current = token
    leave(null)
    if (current) {
      try {
        await api.signOut(current)
      } catch {
        /* the token still expires on its own */
      }
    }
  }

  async function patchAccount(patch: Partial<Account> & { id: string }) {
    if (!account || !token) return
    const next: Account = { ...account, ...patch }
    // optimistic, so the masthead and business name update without a wait
    setAccount(next)
    saveSession(token, next)
    try {
      const result = await api.updateAccount(token, {
        name: patch.name,
        kind: patch.kind,
        business: patch.business,
      })
      saveSession(token, result.account)
      setAccount(result.account)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) leave('Your session expired. Sign in again.')
      // otherwise keep the local change; the next successful save re-sends it
    }
  }

  /**
   * Deleting is the one action that must not leave a local copy behind: the
   * cached book would otherwise reappear if someone signed in again with the
   * same email.
   */
  async function deleteAccount(password?: string) {
    if (!account || !token) return
    await api.deleteAccount(token, password)
    try {
      localStorage.removeItem(`folio.book.v1:${account.id}`)
    } catch {
      /* nothing cached */
    }
    leave(null)
  }

  async function switchKind(kind: Account['kind']) {
    if (!account) return
    const business =
      kind === 'business'
        ? (account.business ?? {
            name: settings.household || account.name,
            model: 'services' as const,
            tracksCogs: true,
            targetMargin: 20,
          })
        : undefined
    await patchAccount({ id: account.id, kind, business })
    if (kind === 'business' && business) {
      setSettings((s) => ({ ...s, household: business.name }))
    }
  }

  if (resetCode) {
    return (
      <ResetPasswordPage
        code={resetCode}
        onDone={() => {
          window.history.replaceState(null, '', window.location.pathname)
          setResetCode('')
        }}
      />
    )
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-[12.5px] text-faint">Opening your book…</p>
      </div>
    )
  }

  if (!account) {
    return (
      <>
        <InstallHint />
        <Onboarding
          hasAccounts={false}
          busy={busy}
          error={error}
          pendingGoogle={pendingGoogle}
          onClearGoogle={() => {
            setPendingGoogle(null)
            setError(null)
          }}
          onCreate={handleCreate}
          onSignIn={handleSignIn}
          onGoogle={handleGoogleCredential}
          rememberedEmail=""
        />
      </>
    )
  }

  return (
    <App
      key={account.id}
      account={account}
      token={token}
      settings={settings}
      onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
      onAccountChange={patchAccount}
      onSwitchKind={switchKind}
      onSignOut={signOut}
      onSessionLost={() => leave('Your session expired. Sign in again.')}
      onDeleteAccount={deleteAccount}
      onResetAll={() => {
        setSettings({ ...DEFAULT_SETTINGS })
        applySettingsToDocument(DEFAULT_SETTINGS)
        configureMoney(DEFAULT_SETTINGS.currency, DEFAULT_SETTINGS.hideCents)
      }}
    />
  )
}

registerOfflineShell()

const root = document.getElementById('root')

if (root) {
  createRoot(root).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
}
