export interface CurrencyDef {
  code: string
  name: string
  locale: string
  note?: string
}

export const CURRENCIES: CurrencyDef[] = [
  { code: 'USD', name: 'US dollar', locale: 'en-US', note: '$' },
  { code: 'EUR', name: 'Euro', locale: 'de-DE', note: '€' },
  { code: 'GBP', name: 'Pound sterling', locale: 'en-GB', note: '£' },
  { code: 'CAD', name: 'Canadian dollar', locale: 'en-CA', note: 'CA$' },
  { code: 'AUD', name: 'Australian dollar', locale: 'en-AU', note: 'A$' },
  { code: 'CHF', name: 'Swiss franc', locale: 'de-CH', note: 'CHF' },
  { code: 'JPY', name: 'Japanese yen', locale: 'ja-JP', note: 'no cents' },
  { code: 'INR', name: 'Indian rupee', locale: 'en-IN', note: '₹' },
  { code: 'NGN', name: 'Nigerian naira', locale: 'en-NG', note: '₦' },
  { code: 'BRL', name: 'Brazilian real', locale: 'pt-BR', note: 'R$' },
  { code: 'ZAR', name: 'South African rand', locale: 'en-ZA', note: 'R' },
  { code: 'SEK', name: 'Swedish krona', locale: 'sv-SE', note: 'kr' },
]

const ZERO_DECIMAL = new Set(['JPY'])

let active: CurrencyDef = CURRENCIES[0]
let hideCents = false

/** Anything that is not a finite number is treated as zero. */
function safe(value: number) {
  return Number.isFinite(value) ? value : 0
}

export function configureMoney(code: string, hide: boolean) {
  active = CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
  hideCents = hide
}

export function currencyCode() {
  return active.code
}

export function currencyName() {
  return active.name
}

export function currencySymbol() {
  try {
    const parts = new Intl.NumberFormat(active.locale, {
      style: 'currency',
      currency: active.code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? active.code
  } catch {
    return active.code
  }
}

function decimals(cents?: boolean) {
  if (ZERO_DECIMAL.has(active.code)) return 0
  return cents && !hideCents ? 2 : 0
}

export function money(raw: number, opts: { cents?: boolean; sign?: boolean } = {}) {
  const value = safe(raw)
  const { cents = false, sign = false } = opts
  const places = decimals(cents)
  let text: string
  try {
    text = new Intl.NumberFormat(active.locale, {
      style: 'currency',
      currency: active.code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    }).format(Math.abs(value))
  } catch {
    text = `${active.code} ${Math.abs(value).toFixed(places)}`
  }
  if (sign) return `${value < 0 ? '−' : '+'}${text}`
  return value < 0 ? `−${text}` : text
}

export function smartMoney(raw: number) {
  const value = safe(raw)
  const hasCents = Math.round(Math.abs(value) * 100) % 100 !== 0
  return money(value, { cents: hasCents })
}

export function smartSigned(value: number) {
  const hasCents = Math.round(Math.abs(value) * 100) % 100 !== 0
  return money(value, { cents: hasCents, sign: true })
}

export function compactMoney(value: number) {
  const abs = Math.abs(value)
  const negative = value < 0
  const places = ZERO_DECIMAL.has(active.code) ? 0 : 1
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000
    return `${negative ? '−' : ''}${currencySymbol()}${m.toFixed(places).replace(/\.0$/, '')}m`
  }
  if (abs >= 1000) {
    const k = abs / 1000
    const text = k >= 10 ? String(Math.round(k)) : k.toFixed(places).replace(/\.0$/, '')
    return `${negative ? '−' : ''}${currencySymbol()}${text}k`
  }
  return money(round(value))
}

function round(v: number) {
  return Math.round(v)
}
