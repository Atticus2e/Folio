/**
 * Styles, not colour schemes. Each one sets its own type, shape, rule weight and
 * paper — see the `[data-theme]` blocks in src/style.css.
 */
export type ThemeId =
  | 'ledger'
  | 'almanac'
  | 'afterhours'
  | 'console'
  | 'daylight'
  | 'ember'

export interface ThemeDef {
  id: ThemeId
  name: string
  blurb: string
  /** One short line, so the choice is clear before it is made. */
  traits?: string[]
  swatches: string[]
  dark?: boolean
  /** Preview sample: the face and the paper's own ink. */
  sample: { display: string; body: string; paper: string; ink: string; accent: string }
  /** How the preview's rule should be drawn, so shapes read before you click. */
  preview?: { radius: number; fontWeight?: number; tracking?: string }
}

export const THEMES: ThemeDef[] = [
  {
    id: 'ledger',
    name: 'Ledger',
    blurb: 'Quiet account book. Serif figures, hairline rules.',
    swatches: ['#f4f3ec', '#d9d6c8', '#26473c', '#9a6b22'],
    sample: {
      display: "'Newsreader', Georgia, serif",
      body: "'Hanken Grotesk', system-ui, sans-serif",
      paper: '#f4f3ec',
      ink: '#1e241f',
      accent: '#26473c',
    },
  },
  {
    id: 'almanac',
    name: 'Almanac',
    blurb: 'Printed almanac. Butter paper, rounded frames.',
    swatches: ['#f1e8d4', '#dccbab', '#1f4a3d', '#b06a1d'],
    sample: {
      display: "'Fraunces', Georgia, serif",
      body: "'Hanken Grotesk', system-ui, sans-serif",
      paper: '#f1e8d4',
      ink: '#2b2118',
      accent: '#1f4a3d',
    },
  },
  {
    id: 'afterhours',
    name: 'Afterhours',
    blurb: 'Night edition. Mint figures on near-black.',
    swatches: ['#0f1211', '#26302c', '#9fe6c0', '#e9b45c'],
    dark: true,
    sample: {
      display: "'Space Grotesk', system-ui, sans-serif",
      body: "'Space Grotesk', system-ui, sans-serif",
      paper: '#0f1211',
      ink: '#eef2ea',
      accent: '#9fe6c0',
    },
  },
  {
    id: 'console',
    name: 'Console',
    blurb: 'Instrument panel. Cobalt figures, mono labels.',
    swatches: ['#f7f9fb', '#dfe5ee', '#1b4dff', '#0f9e8a'],
    sample: {
      display: "'Jost', system-ui, sans-serif",
      body: "'JetBrains Mono', monospace",
      paper: '#f7f9fb',
      ink: '#14181f',
      accent: '#1b4dff',
    },
    preview: { radius: 6, fontWeight: 500, tracking: '-0.03em' },
  },
  {
    id: 'daylight',
    name: 'Daylight',
    blurb: 'Studio sheet. Black type on pure white.',
    swatches: ['#ffffff', '#e4e2dc', '#12100e', '#c2410c'],
    sample: {
      display: "'Instrument Serif', Georgia, serif",
      body: "'Inter', system-ui, sans-serif",
      paper: '#ffffff',
      ink: '#12100e',
      accent: '#c2410c',
    },
    preview: { radius: 2, fontWeight: 400, tracking: '-0.015em' },
  },
  {
    id: 'ember',
    name: 'Ember',
    blurb: 'Warm night edition. Amber figures on espresso.',
    swatches: ['#17120e', '#33291f', '#f0a54a', '#e8795b'],
    dark: true,
    sample: {
      display: "'Newsreader', Georgia, serif",
      body: "'Hanken Grotesk', system-ui, sans-serif",
      paper: '#17120e',
      ink: '#f3e9db',
      accent: '#f0a54a',
    },
    preview: { radius: 8, fontWeight: 400, tracking: '-0.01em' },
  },
]

const LEGACY_THEMES: Record<string, ThemeId> = {
  paper: 'ledger',
  linen: 'almanac',
  dusk: 'afterhours',
}

export interface Settings {
  version: 1
  theme: ThemeId
  currency: string
  hideCents: boolean
  reduceMotion: boolean
  household: string
  /**
   * True once the reader has picked a currency themselves. Until then the app
   * may suggest one from their country; after, it never overrides them. Kept on
   * the settings so a restored backup does not lose the distinction.
   */
  currencyChosen?: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'ledger',
  currency: 'USD',
  hideCents: false,
  reduceMotion: false,
  household: 'Our household',
}

const KEY = 'daybook.settings.v1'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_SETTINGS
    return normalizeSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_SETTINGS
  }
}

/**
 * Merges whatever was stored (or restored from a backup) over the defaults, so a
 * missing option or an unknown theme can never leave the app in a broken state.
 */
export function normalizeSettings(value: unknown, fallback: Settings = DEFAULT_SETTINGS): Settings {
  const input = value && typeof value === 'object' ? (value as Partial<Settings>) : {}
  const next: Settings = { ...fallback, ...input, version: 1 }
  if (!THEMES.some((t) => t.id === next.theme)) {
    next.theme = LEGACY_THEMES[String(next.theme)] ?? fallback.theme
  }
  if (typeof next.currency !== 'string') next.currency = fallback.currency
  next.currencyChosen = next.currencyChosen === true
  next.hideCents = next.hideCents === true
  next.reduceMotion = next.reduceMotion === true
  next.household =
    typeof next.household === 'string' && next.household.trim()
      ? next.household.slice(0, 40)
      : fallback.household
  return next
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* the choice still applies for this session */
  }
}

export function applySettingsToDocument(settings: Settings) {
  const root = document.documentElement
  root.dataset.theme = settings.theme
  root.classList.toggle('reduce-motion', settings.reduceMotion)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const colors: Record<ThemeId, string> = {
      ledger: '#f4f3ec',
      almanac: '#f1e8d4',
      afterhours: '#0f1211',
      console: '#f7f9fb',
      daylight: '#ffffff',
      ember: '#17120e',
    }
    meta.setAttribute('content', colors[settings.theme])
  }
}
