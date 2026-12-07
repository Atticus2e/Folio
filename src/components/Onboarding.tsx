import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Briefcase, Check, Eye, EyeOff, Home, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { BRAND } from '@/lib/brand'
import { Wordmark } from '@/components/Wordmark'
import { GoogleButton } from '@/components/GoogleButton'
import { api } from '@/lib/api'
import {
  BUSINESS_MODELS,
  type AccountKind,
  type BusinessModel,
  type BusinessProfile,
} from '@/lib/accounts'

export interface GoogleProfile {
  email: string
  name: string
  picture?: string
  /** The raw ID token. The server verifies it; nothing here is trusted. */
  credential?: string
}

export interface OnboardingResult {
  mode: 'signup' | 'signin'
  provider: 'email' | 'google'
  name: string
  email: string
  password: string
  kind: AccountKind
  business?: BusinessProfile
  google?: GoogleProfile
}

type Step = 'welcome' | 'identify' | 'forgot' | 'needs' | 'business' | 'review'

/**
 * First run. Say who you are, choose what you are planning for, and (for a
 * business) describe it. Nothing is stored until the account is created.
 */
export function Onboarding({
  hasAccounts,
  onCreate,
  onSignIn,
  onGoogle,
  pendingGoogle,
  onClearGoogle,
  busy,
  error,
  rememberedEmail = '',
}: {
  hasAccounts: boolean
  onCreate: (result: OnboardingResult) => void
  onSignIn: (email: string, password: string) => void
  onGoogle: (credential: string) => void
  pendingGoogle: GoogleProfile | null
  onClearGoogle: () => void
  busy: boolean
  error: string | null
  rememberedEmail?: string
}) {
  const [step, setStep] = useState<Step>('welcome')
  const [mode, setMode] = useState<'signup' | 'signin'>(hasAccounts ? 'signin' : 'signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState(rememberedEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [kind, setKind] = useState<AccountKind | null>(null)
  const [businessName, setBusinessName] = useState('')
  const [model, setModel] = useState<BusinessModel>('services')
  const [tracksCogs, setTracksCogs] = useState(true)
  const [targetMargin, setTargetMargin] = useState('20')
  const [localError, setLocalError] = useState<string | null>(null)
  // Reset is a request, not a step you can complete here: the reply is
  // deliberately the same whether or not the address has an account.
  const [resetSent, setResetSent] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)

  const google = pendingGoogle
  const shownError = localError ?? error

  // A Google profile means identity is settled; go straight to the questions.
  useEffect(() => {
    if (google) setStep((s) => (s === 'welcome' ? 'needs' : s))
    else setStep((s) => (s === 'needs' || s === 'business' || s === 'review' ? 'welcome' : s))
  }, [google])

  function checkIdentity() {
    if (mode === 'signup' && !name.trim()) return setLocalError('Tell us what to call you.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setLocalError('That email address looks incomplete.')
    }
    if (mode === 'signup' && password.length < 8) {
      return setLocalError('Use at least 8 characters for the password.')
    }
    if (mode === 'signin' && !password) return setLocalError('Enter your password.')
    setLocalError(null)
    if (mode === 'signin') {
      onSignIn(email.trim(), password)
      return
    }
    setStep('needs')
  }

  async function sendReset() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setLocalError('That email address looks incomplete.')
    }
    setResetBusy(true)
    setLocalError(null)
    try {
      await api.forgotPassword(email.trim().toLowerCase())
      setResetSent(true)
    } catch {
      setLocalError('That could not be sent. Try again in a moment.')
    } finally {
      setResetBusy(false)
    }
  }

  function checkNeeds() {
    if (!kind) return setLocalError('Choose what you are planning for.')
    setLocalError(null)
    if (kind === 'business') {
      setStep('business')
      return
    }
    finish('personal')
  }

  function checkBusiness() {
    if (!businessName.trim()) {
      return setLocalError('Give the business a name — it appears on the ledger.')
    }
    const margin = Number(targetMargin)
    if (!Number.isFinite(margin) || margin < 0 || margin > 90) {
      return setLocalError('Choose a target margin between 0 and 90 percent.')
    }
    setLocalError(null)
    setStep('review')
  }

  function finish(finalKind: AccountKind) {
    const business: BusinessProfile | undefined =
      finalKind === 'business'
        ? {
            name: businessName.trim(),
            model,
            tracksCogs,
            targetMargin: Math.min(90, Math.max(0, Number(targetMargin) || 0)),
          }
        : undefined

    if (google) {
      onCreate({
        mode: 'signup',
        provider: 'google',
        name: google.name,
        email: google.email,
        password: '',
        kind: finalKind,
        business,
        google,
      })
      return
    }

    onCreate({
      mode: 'signup',
      provider: 'email',
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      kind: finalKind,
      business,
    })
  }

  const displayName = google?.name ?? name
  const displayEmail = google?.email ?? email

  const barCount = google ? 3 : 4
  const barIndex = google
    ? step === 'review'
      ? 2
      : step === 'business'
        ? 1
        : 0
    : step === 'review'
      ? 3
      : step === 'business'
        ? 2
        : step === 'needs'
          ? 1
          : 0
  const stepLabel = google
    ? step === 'review'
      ? 'Step 3 of 3'
      : step === 'business'
        ? 'Step 2 of 3'
        : 'Step 1 of 3'
    : step === 'review'
      ? 'Step 4 of 4'
      : step === 'business'
        ? 'Step 3 of 4'
        : step === 'needs'
          ? 'Step 2 of 4'
          : 'Step 1 of 4'

  return (
    <div className="min-h-screen">
      <div className="safe-top safe-bottom mx-auto grid min-h-screen max-w-[1040px] gap-8 px-4 py-6 sm:px-8 sm:py-10 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:py-14">
        {/* ---------- left: the case for Folio ---------- */}
        <div className="max-w-[440px]">
          <h1>
            <Wordmark size="lg" descriptor={false} />
          </h1>
          <p className="mt-2.5 text-[11.5px] tracking-[0.14em] text-faint uppercase">
            {BRAND.tagline}
          </p>

          <p className="mt-5 font-display text-[26px] leading-[1.2] text-ink">
            {kind === 'business' ? BRAND.businessLine : BRAND.personalLine}
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft">
            {kind === 'business'
              ? `${BRAND.name} keeps the top line honest: what came in, what it cost to earn, what is left over, and what you can safely draw.`
              : 'A quiet ledger for one household. Log a line, set a budget, and see where the year is heading before it arrives.'}
          </p>

          <ul className="mt-7 grid gap-3">
            {(kind === 'business'
              ? [
                  'Gross profit and margin on every income line',
                  'Running costs kept separate from cost of sales',
                  'Owner drawings shown against profit, not as an expense',
                ]
              : [
                  'Written lines and recurring bills in one ledger',
                  'Budgets that show their pace through the month',
                  'Savings goals and a twelve-month outlook',
                ]
            ).map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-[12.5px] text-ink-soft">
                <Check className="mt-[2px] size-3.5 shrink-0 text-pine" />
                {line}
              </li>
            ))}
          </ul>

          <p className="mt-8 max-w-[38ch] text-[11.5px] leading-relaxed text-faint">
            {BRAND.supportNote} You can export everything at any time.
          </p>
        </div>

        {/* ---------- right: the form ---------- */}
        <div className="panel rounded-[6px] border border-hair bg-card p-4 sm:p-6">
          {step !== 'forgot' && (
            <>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: barCount }).map((_, i) => (
                  <span
                    key={i}
                    className="h-[3px] flex-1 rounded-full"
                    style={{
                      background: i <= barIndex ? 'var(--db-pine)' : 'var(--db-hair)',
                      opacity: i <= barIndex ? 1 : 0.7,
                    }}
                  />
                ))}
              </div>

              <p className="mt-3 text-[11px] text-faint">{stepLabel}</p>
            </>
          )}

          {step === 'welcome' && (
            <div>
              <h2 className="mt-1 font-display text-[24px] leading-tight text-ink">
                Start a book
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                Already have one? Your book follows you to any device.
              </p>

              <div className="mt-5">
                <GoogleButton onCredential={onGoogle} />
              </div>

              <div className="my-4 flex items-center gap-3">
                <span className="h-px flex-1 bg-hair" />
                <span className="text-[10.5px] tracking-[0.06em] text-faint uppercase">or</span>
                <span className="h-px flex-1 bg-hair" />
              </div>

              <Button
                onClick={() => {
                  setMode(hasAccounts ? 'signin' : 'signup')
                  setLocalError(null)
                  setStep('identify')
                }}
                className="h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                {hasAccounts ? 'Sign in with email' : 'Create an account'}
                <ArrowRight className="size-3.5" />
              </Button>

              <p className="mt-3 text-center text-[11px] text-faint">
                {hasAccounts ? 'New to Folio? ' : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(hasAccounts ? 'signup' : 'signin')
                    setLocalError(null)
                    setStep('identify')
                  }}
                  className="text-ink underline decoration-hair underline-offset-4 hover:decoration-ink/40"
                >
                  {hasAccounts ? 'Create one' : 'Sign in'}
                </button>
              </p>
            </div>
          )}

          {step === 'identify' && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null)
                  setStep('welcome')
                }}
                className="focusable -ml-1 flex items-center gap-1 text-[11.5px] text-faint hover:text-ink"
              >
                <ArrowLeft className="size-3" /> Back
              </button>
              <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">
                {mode === 'signin' ? 'Sign in' : 'Your details'}
              </h2>
              <p className="mt-1.5 text-[12.5px] text-ink-soft">
                {mode === 'signin'
                  ? 'Use the email and password for your account.'
                  : 'Your book syncs wherever you sign in.'}
              </p>

              <div className="mt-4 grid gap-3">
                {mode === 'signup' && (
                  <Field label="Your name" htmlFor="ob-name">
                    <Input
                      id="ob-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Okafor"
                      autoComplete="name"
                      autoFocus
                    />
                  </Field>
                )}
                <Field label="Email" htmlFor="ob-email">
                  <Input
                    id="ob-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@studio.co"
                    autoComplete="email"
                    autoFocus={mode === 'signin'}
                  />
                </Field>
                <Field
                  label="Password"
                  hint={mode === 'signup' ? '8 characters or more' : undefined}
                  htmlFor="ob-password"
                >
                  <div className="relative">
                    <Input
                      id="ob-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && checkIdentity()}
                      placeholder="••••••••"
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="focusable absolute right-1 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-faint hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                  </div>
                </Field>
              </div>

              <ErrorLine message={shownError} />

              <Button
                onClick={checkIdentity}
                disabled={busy}
                className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {mode === 'signin' ? 'Sign in' : 'Continue'}
                {!busy && <ArrowRight className="size-3.5" />}
              </Button>

              {mode === 'signin' && (
                <p className="mt-2 text-center text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null)
                      setResetSent(false)
                      setStep('forgot')
                    }}
                    className="text-faint underline decoration-hair underline-offset-4 hover:text-ink hover:decoration-ink/40"
                  >
                    Forgot your password?
                  </button>
                </p>
              )}

              <p className="mt-3 text-center text-[11px] text-faint">
                {mode === 'signin' ? 'No account yet? ' : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'signin' ? 'signup' : 'signin')
                    setLocalError(null)
                  }}
                  className="text-ink underline decoration-hair underline-offset-4 hover:decoration-ink/40"
                >
                  {mode === 'signin' ? 'Create one' : 'Sign in'}
                </button>
              </p>
            </div>
          )}

          {step === 'forgot' && (
            <div>
              <StepBack
                onClick={() => {
                  setLocalError(null)
                  setStep('identify')
                }}
              />
              <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">
                {resetSent ? 'Check your email' : 'Reset your password'}
              </h2>

              {resetSent ? (
                <>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                    If <span className="text-ink">{email.trim()}</span> has an account, a link is on
                    its way. It works once and lasts an hour.
                  </p>
                  <Button
                    onClick={() => {
                      setResetSent(false)
                      setLocalError(null)
                      setMode('signin')
                      setStep('identify')
                    }}
                    className="mt-5 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
                  >
                    Back to sign in
                    <ArrowRight className="size-3.5" />
                  </Button>
                </>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    void sendReset()
                  }}
                >
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                    We will send a link to set a new one. Your book is not touched.
                  </p>
                  <div className="mt-4">
                    <Field label="Email" htmlFor="ob-email">
                      <Input
                        id="ob-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alex@studio.co"
                        autoComplete="email"
                        autoFocus
                      />
                    </Field>
                  </div>

                  <ErrorLine message={shownError} />

                  <Button
                    type="submit"
                    disabled={resetBusy}
                    className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
                  >
                    {resetBusy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    Send the link
                    {!resetBusy && <ArrowRight className="size-3.5" />}
                  </Button>
                </form>
              )}
            </div>
          )}

          {step === 'needs' && (
            <div>
              <StepBack
                onClick={() => {
                  setLocalError(null)
                  if (google) onClearGoogle()
                  else setStep('identify')
                }}
              />
              {google && <GoogleIdentity profile={google} />}
              <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">
                What are you planning for?
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                You can change this later.
              </p>

              <div role="radiogroup" aria-label="Account type" className="mt-4 grid gap-2.5">
                <KindCard
                  selected={kind === 'personal'}
                  onSelect={() => {
                    setKind('personal')
                    setLocalError(null)
                  }}
                  icon={<Home className="size-4" />}
                  title="Personal"
                  body="Household income, spending, budgets and savings goals."
                  points={['This month & the year ahead', 'Budgets and savings goals']}
                />
                <KindCard
                  selected={kind === 'business'}
                  onSelect={() => {
                    setKind('business')
                    setLocalError(null)
                  }}
                  icon={<Briefcase className="size-4" />}
                  title="Business"
                  body="Revenue, cost of sales, gross margin, profit and owner draws."
                  points={['Profit & loss each month', 'Gross and net margin']}
                />
              </div>

              <ErrorLine message={shownError} />

              <Button
                onClick={checkNeeds}
                disabled={busy}
                className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                Continue <ArrowRight className="size-3.5" />
              </Button>
            </div>
          )}

          {step === 'business' && (
            <div>
              <StepBack
                onClick={() => {
                  setLocalError(null)
                  setStep('needs')
                }}
              />
              <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">
                Tell us about the business
              </h2>
              <p className="mt-1.5 text-[12.5px] text-ink-soft">So the first month already makes sense.</p>

              <div className="mt-4 grid gap-3">
                <Field label="Business name" htmlFor="ob-biz">
                  <Input
                    id="ob-biz"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Studio Alder"
                    autoFocus
                  />
                </Field>

                <div>
                  <p className="text-[12px] font-medium text-ink-soft">How does it earn?</p>
                  <div
                    role="radiogroup"
                    aria-label="Business model"
                    className="mt-1.5 grid grid-cols-2 gap-1.5"
                  >
                    {BUSINESS_MODELS.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        role="radio"
                        aria-checked={model === m.value}
                        onClick={() => setModel(m.value)}
                        className={`focusable rounded-[4px] border px-2.5 py-2 text-left transition-colors ${
                          model === m.value ? 'border-pine bg-paper-deep' : 'border-hair hover:border-ink/25'
                        }`}
                      >
                        <span className="block text-[12px] text-ink">{m.label}</span>
                        <span className="mt-0.5 block text-[10.5px] leading-snug text-faint">
                          {m.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-[4px] border border-hair px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={tracksCogs}
                    onChange={(e) => setTracksCogs(e.target.checked)}
                    className="mt-[3px] size-3.5 accent-[var(--db-pine)]"
                  />
                  <span>
                    <span className="block text-[12px] text-ink">Track cost of sales</span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-faint">
                      So gross margin is real, not guessed.
                    </span>
                  </span>
                </label>

                <Field label="Target net margin" hint="percent of revenue" htmlFor="ob-margin">
                  <div className="flex items-center gap-2">
                    <Input
                      id="ob-margin"
                      inputMode="numeric"
                      value={targetMargin}
                      onChange={(e) => setTargetMargin(e.target.value.replace(/[^\d.]/g, ''))}
                      className="w-20"
                    />
                    <span className="text-[12px] text-faint">%</span>
                    <span className="ml-auto text-right text-[11px] leading-snug text-faint">
                      Used to suggest a safe owner draw.
                    </span>
                  </div>
                </Field>
              </div>

              <ErrorLine message={shownError} />

              <Button
                onClick={checkBusiness}
                disabled={busy}
                className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                Continue <ArrowRight className="size-3.5" />
              </Button>
            </div>
          )}

          {step === 'review' && (
            <div>
              <StepBack
                onClick={() => {
                  setLocalError(null)
                  setStep('business')
                }}
              />
              <h2 className="mt-2 font-display text-[24px] leading-tight text-ink">Ready to open</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                It opens empty, ready for your first line.
              </p>

              <dl className="mt-4 divide-y divide-hair rounded-[4px] border border-hair">
                {[
                  ['Name', displayName],
                  ['Email', displayEmail],
                  ['Sign-in', google ? 'Google' : 'Email & password'],
                  ['Account', 'Business'],
                  ['Business', businessName],
                  ['Model', BUSINESS_MODELS.find((m) => m.value === model)?.label ?? ''],
                  ['Cost of sales', tracksCogs ? 'Tracked' : 'Not tracked'],
                  ['Target margin', `${targetMargin}%`],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-3 px-3 py-2">
                    <dt className="text-[11.5px] text-faint">{k}</dt>
                    <dd className="truncate text-right text-[12px] text-ink">{v}</dd>
                  </div>
                ))}
              </dl>

              <ErrorLine message={shownError} />

              <Button
                onClick={() => finish('business')}
                disabled={busy}
                className="mt-4 h-10 w-full gap-1.5 rounded-[4px] bg-pine text-[13px] text-primary-foreground hover:bg-pine-soft"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                Open the book
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StepBack({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focusable -ml-1 flex items-center gap-1 text-[11.5px] text-faint hover:text-ink"
    >
      <ArrowLeft className="size-3" /> Back
    </button>
  )
}

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="mt-3 text-[11.5px] leading-snug text-brick">
      {message}
    </p>
  )
}

function GoogleIdentity({ profile }: { profile: GoogleProfile }) {
  return (
    <div className="mt-3 flex items-center gap-2.5 border-b border-hair pb-3">
      {profile.picture ? (
        <img
          src={profile.picture}
          alt=""
          className="size-7 rounded-full border border-hair object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className="flex size-7 items-center justify-center rounded-full bg-paper-deep text-[11px] text-ink-soft">
          {profile.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[12px] text-ink">{profile.name}</p>
        <p className="truncate text-[10.5px] text-faint">{profile.email}</p>
      </div>
      <span className="ml-auto flex shrink-0 items-center gap-1 text-[10.5px] text-pine">
        <Check className="size-3" /> Google
      </span>
    </div>
  )
}

function KindCard({
  selected,
  onSelect,
  icon,
  title,
  body,
  points,
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  title: string
  body: string
  points: string[]
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`focusable rounded-[5px] border px-3 py-3 text-left transition-colors ${
        selected ? 'border-pine bg-paper-deep' : 'border-hair hover:border-ink/25'
      }`}
    >
      <span className="flex items-center gap-2">
        <span className={selected ? 'text-pine' : 'text-faint'}>{icon}</span>
        <span className="text-[13px] font-medium text-ink">{title}</span>
        {selected && <Check className="ml-auto size-3.5 text-pine" />}
      </span>
      <span className="mt-1 block text-[11.5px] leading-snug text-ink-soft">{body}</span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
        {points.map((p) => (
          <span key={p} className="text-[10.5px] text-faint">
            · {p}
          </span>
        ))}
      </span>
    </button>
  )
}
