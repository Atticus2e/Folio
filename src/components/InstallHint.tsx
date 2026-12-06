import { useEffect, useState } from 'react'
import { Share, X } from 'lucide-react'

/**
 * Offers to install Folio to the home screen.
 *
 * Three cases, and it stays silent in the last two:
 *  - Chrome/Edge on Android or desktop fire `beforeinstallprompt`; we keep the
 *    event and show a real Install button.
 *  - Safari on iOS has no such event, so we show the Share-sheet instructions
 *    instead, which is the only way to install there.
 *  - Already running installed, or the reader dismissed it: nothing at all.
 *
 * Dismissal is remembered locally because the banner is an offer, not a nag.
 */

const KEY = 'folio.install.dismissed.v1'

interface PromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function InstallHint() {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    if (isStandalone()) return
    try {
      if (localStorage.getItem(KEY)) return
    } catch {
      return
    }
    setDismissed(false)
    setIos(isIos())

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as PromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (dismissed) return null
  // Nothing to offer: no prompt event (e.g. Firefox, desktop Safari) and not iOS.
  if (!prompt && !ios) return null

  function close() {
    setDismissed(true)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* private mode: it will reappear next time, which is fine */
    }
  }

  return (
    <div className="mx-auto max-w-[1220px] px-4 pt-3 sm:px-8">
      <div className="flex items-start gap-3 rounded-[4px] border border-hair bg-card px-3.5 py-3">
        <div className="min-w-0 flex-1 text-[12px] leading-relaxed text-ink-soft">
          {prompt ? (
            <>
              <span className="text-ink">Keep Folio on your home screen.</span> It opens full
              screen, like an app.
            </>
          ) : (
            <>
              <span className="text-ink">Add Folio to your home screen.</span> Tap{' '}
              <Share className="mb-0.5 inline size-3.5 text-pine" aria-label="Share" /> Share,
              then <span className="text-ink">Add to Home Screen</span>.
            </>
          )}
        </div>
        {prompt && (
          <button
            type="button"
            onClick={async () => {
              await prompt.prompt()
              const choice = await prompt.userChoice
              if (choice.outcome === 'accepted') close()
            }}
            className="focusable shrink-0 rounded-[3px] bg-pine px-3 py-1.5 text-[12px] text-primary-foreground hover:bg-pine-soft"
          >
            Install
          </button>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="Dismiss"
          className="focusable shrink-0 rounded-[3px] p-1 text-faint hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
