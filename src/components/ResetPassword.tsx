import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Wordmark } from '@/components/Wordmark'
import { api, ApiError } from '@/lib/api'
import { BRAND } from '@/lib/brand'

/**
 * The page the emailed link opens: `/#/reset?code=…`.
 *
 * It is deliberately outside the signed-in app. Someone who cannot remember
 * their password cannot sign in either, so this page must work with no session
 * at all — the code in the address is the only thing it trusts.
 */
export function ResetPasswordPage({ code, onDone }: { code: string; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit() {
    if (password.length < 8) return setError('Use at least 8 characters for the new password.')
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    setError(null)
    try {
      await api.resetPassword(code, password)
      // Drop the code from the address immediately. It is single use, but a
      // refresh on the "password changed" screen would still replay it and show
      // "that link has already been used" instead of the friendly result.
      window.history.replaceState(null, '', window.location.pathname)
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That did not go through. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="flex justify-center">
          <Wordmark size="lg" descriptor={false} />
        </div>

        <div className="panel mt-6 rounded-[6px] border border-hair bg-card p-5 sm:p-6">
          {done ? (
            <div>
              <h1 className="font-display text-[22px] leading-tight text-ink">Password changed</h1>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
                Sign in with the new password. Any other device that was signed in has been
                signed out.
              </p>
              <Button
                onClick={onDone}
                className="mt-5 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                Sign in
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              <h1 className="font-display text-[22px] leading-tight text-ink">
                Choose a new password
              </h1>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
                This link works once. Your book and everything in it stays as it was.
              </p>

              <div className="mt-4 grid gap-3">
                <Field label="New password" hint="8 characters or more" htmlFor="reset-password">
                  <div className="relative">
                    <Input
                      id="reset-password"
                      type={show ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      autoFocus
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShow((v) => !v)}
                      aria-label={show ? 'Hide password' : 'Show password'}
                      className="focusable absolute right-1 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-faint hover:text-ink"
                    >
                      {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                  </div>
                </Field>
                <Field label="Again" htmlFor="reset-confirm">
                  <Input
                    id="reset-confirm"
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                  />
                </Field>
              </div>

              {error && (
                <p role="alert" className="mt-3 text-[11.5px] leading-snug text-brick">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={busy}
                className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Set the password
                {!busy && <ArrowRight className="size-3.5" />}
              </Button>

              <p className="mt-3 text-center text-[11px] leading-relaxed text-faint">
                {BRAND.supportNote}
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
