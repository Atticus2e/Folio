/**
 * Google Identity Services, loaded only when the server says it is configured.
 *
 * The client ID comes from the server (`GET /api/config`) rather than the build,
 * so it is set once as a Worker variable instead of being baked into every
 * build. Both web and native use the same code: the server verifies the token,
 * so nothing here is trusted for identity.
 */

import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'

interface GoogleCredentialResponse {
  credential?: string
}
interface GoogleAccounts {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string
        callback: (response: GoogleCredentialResponse) => void
      }) => void
      renderButton: (parent: HTMLElement, options: Record<string, string | number | boolean>) => void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleAccounts
  }
}

const SCRIPT_ID = 'google-identity'
let configPromise: Promise<string> | null = null

/** The Google client ID, or '' when the server has not been given one. */
export function googleClientId(): Promise<string> {
  if (!configPromise) {
    configPromise = api
      .config()
      .then((config: { googleClientId?: string }) => config.googleClientId ?? '')
      .catch(() => '')
  }
  return configPromise ?? Promise.resolve('')
}

function loadScript(): Promise<void> {
  if (window.google) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('google script')))
      return
    }
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('google script'))
    document.head.appendChild(script)
  })
}

/**
 * True inside the Capacitor shell (iOS/Android) and false in a browser.
 * Written defensively: `window.Capacitor` only exists once the native bridge
 * has injected it.
 */
export function isNativeShell(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return Boolean(cap?.isNativePlatform?.())
}

export function GoogleButton({
  onCredential,
  disabled,
}: {
  onCredential: (credential: string) => void
  disabled?: boolean
}) {
  const holder = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const native = isNativeShell()
  const [state, setState] = useState<'loading' | 'ready' | 'off' | 'failed' | 'blocked' | 'native'>(
    'loading',
  )

  useEffect(() => {
    let cancelled = false
    const cleanups: Array<() => void> = []

    async function mount() {
      // Google's script rejects a capacitor:// or file:// origin outright, so
      // there is nothing to draw. Say why rather than showing a dead button.
      if (native) {
        setState('native')
        return
      }
      const clientId = await googleClientId()
      if (cancelled) return
      if (!clientId) {
        setState('off')
        return
      }
      try {
        await loadScript()
      } catch {
        if (!cancelled) setState('failed')
        return
      }
      if (cancelled) return
      const google = window.google
      if (!google) {
        setState('failed')
        return
      }
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) onCredential(response.credential)
        },
      })
      // The holder is always mounted (see the return below). If it is somehow
      // absent there is nothing to draw into.
      const node = holder.current
      if (!node) {
        setState('failed')
        return
      }
      // Google draws its own iframe at a pixel width we must supply, and it will
      // not shrink to fit. A number larger than the card leaves the button
      // hanging off one side, which reads as an off-centre button, so measure
      // the slot and redraw when it changes.
      let drawnWidth = 0
      function draw() {
        const slot = Math.floor(frame.current?.clientWidth ?? 0)
        if (slot < 200) return
        const w = Math.min(slot, 400)
        if (Math.abs(w - drawnWidth) < 8) return
        drawnWidth = w
        node!.innerHTML = ''
        google!.accounts.id.renderButton(node!, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: w,
        })
      }
      draw()

      const observer = new ResizeObserver(() => {
        if (!cancelled) draw()
      })
      if (frame.current) observer.observe(frame.current)
      cleanups.push(() => observer.disconnect())

      // renderButton returns nothing and silently draws nothing when the origin
      // is not an authorised JavaScript origin for this client ID. An empty
      // holder would leave a blank gap, so check and fall back to the note.
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
      if (cancelled) return
      const drewSomething = node.childElementCount > 0 || Boolean(node.textContent?.trim())
      if (!drewSomething) {
        setState('blocked')
        return
      }
      setState('ready')
    }

    if (!disabled) void mount()
    return () => {
      cancelled = true
      for (const stop of cleanups) stop()
    }
  }, [onCredential, disabled, native])

  // The container must exist BEFORE renderButton runs, so it is always mounted.
  // Google draws into it in place; the fallback sits underneath.
  const fallback = state !== 'ready'

  const note =
    state === 'off'
      ? 'Google sign-in is not set up on this server yet.'
      : state === 'failed'
        ? 'Google sign-in could not be reached. Use email below.'
        : state === 'blocked'
          ? 'Google sign-in is not allowed from this address yet. Use email below.'
          : state === 'native'
            ? 'Google sign-in is not available in the phone app yet. Sign in with email below.'
            : 'Loading Google sign-in…'

  return (
    <div ref={frame} className="w-full">
      {/* Always present so renderButton has a real node to draw into. */}
      <div
        ref={holder}
        className={state === 'ready' ? 'flex min-h-10 w-full justify-center' : ''}
      />

      {fallback && (
        <>
          <button
            type="button"
            disabled
            title={note}
            className="flex h-10 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-[4px] border border-hair bg-card px-3 text-[12.5px] text-ink-soft opacity-70"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <p className="mt-1.5 text-center text-[10.5px] leading-snug text-faint">{note}</p>
        </>
      )}
    </div>
  )
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.6 9.2c0-.6 0-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.4 0 4.5-.8 6-2.3l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.8v2.3A9 9 0 0 0 9 18Z"
      />
      <path fill="#FBBC05" d="M3.9 10.6a5.4 5.4 0 0 1 0-3.4V4.9H.8a9 9 0 0 0 0 8.1l3.1-2.4Z" />
      <path
        fill="#EA4335"
        d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.5A9 9 0 0 0 .8 4.9l3.1 2.3C4.6 5.1 6.6 3.6 9 3.6Z"
      />
    </svg>
  )
}
