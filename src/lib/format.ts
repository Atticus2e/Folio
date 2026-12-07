export interface CurrencyDef {
  code: string
  name: string
  locale: string
  note?: string
}

/**
 * The currencies Folio can display.
 *
 * Grouped so the list reads sensibly in a select: the three most common first,
 * then the Gulf and Middle East (AED was the request that started this), then
 * Asia, then the Americas, then Europe and Africa. Within each group the order
 * is by how likely a reader is to look for it, not alphabetical — a select is
 * scanned, not searched.
 *
 * `locale` decides how the number is punctuated and where the symbol sits, so
 * it matters as much as the code.
 */
export const CURRENCIES: CurrencyDef[] = [
  { code: 'USD', name: 'US dollar', locale: 'en-US', note: '$' },
  { code: 'EUR', name: 'Euro', locale: 'de-DE', note: '€' },
  { code: 'GBP', name: 'Pound sterling', locale: 'en-GB', note: '£' },

  // Gulf and Middle East
  { code: 'AED', name: 'UAE dirham', locale: 'ar-AE', note: 'د.إ' },
  { code: 'SAR', name: 'Saudi riyal', locale: 'ar-SA', note: 'ر.س' },
  { code: 'QAR', name: 'Qatari riyal', locale: 'ar-QA', note: 'ر.ق' },
  { code: 'KWD', name: 'Kuwaiti dinar', locale: 'ar-KW', note: '3 decimals' },
  { code: 'BHD', name: 'Bahraini dinar', locale: 'ar-BH', note: '3 decimals' },
  { code: 'OMR', name: 'Omani rial', locale: 'ar-OM', note: '3 decimals' },
  { code: 'JOD', name: 'Jordanian dinar', locale: 'ar-JO', note: '3 decimals' },
  { code: 'ILS', name: 'Israeli shekel', locale: 'he-IL', note: '₪' },
  { code: 'EGP', name: 'Egyptian pound', locale: 'ar-EG', note: 'E£' },
  { code: 'MAD', name: 'Moroccan dirham', locale: 'fr-MA', note: 'MAD' },
  { code: 'TRY', name: 'Turkish lira', locale: 'tr-TR', note: '₺' },

  // Asia and the Pacific
  { code: 'INR', name: 'Indian rupee', locale: 'en-IN', note: '₹' },
  { code: 'PKR', name: 'Pakistani rupee', locale: 'en-PK', note: '₨' },
  { code: 'BDT', name: 'Bangladeshi taka', locale: 'bn-BD', note: '৳' },
  { code: 'LKR', name: 'Sri Lankan rupee', locale: 'en-LK', note: 'Rs' },
  { code: 'SGD', name: 'Singapore dollar', locale: 'en-SG', note: 'S$' },
  { code: 'MYR', name: 'Malaysian ringgit', locale: 'ms-MY', note: 'RM' },
  { code: 'IDR', name: 'Indonesian rupiah', locale: 'id-ID', note: 'Rp' },
  { code: 'PHP', name: 'Philippine peso', locale: 'en-PH', note: '₱' },
  { code: 'THB', name: 'Thai baht', locale: 'th-TH', note: '฿' },
  { code: 'VND', name: 'Vietnamese dong', locale: 'vi-VN', note: 'no cents' },
  { code: 'CNY', name: 'Chinese yuan', locale: 'zh-CN', note: '¥' },
  { code: 'HKD', name: 'Hong Kong dollar', locale: 'en-HK', note: 'HK$' },
  { code: 'TWD', name: 'New Taiwan dollar', locale: 'zh-TW', note: 'NT$' },
  { code: 'JPY', name: 'Japanese yen', locale: 'ja-JP', note: 'no cents' },
  { code: 'KRW', name: 'South Korean won', locale: 'ko-KR', note: 'no cents' },
  { code: 'AUD', name: 'Australian dollar', locale: 'en-AU', note: 'A$' },
  { code: 'NZD', name: 'New Zealand dollar', locale: 'en-NZ', note: 'NZ$' },

  // The Americas
  { code: 'CAD', name: 'Canadian dollar', locale: 'en-CA', note: 'CA$' },
  { code: 'MXN', name: 'Mexican peso', locale: 'es-MX', note: 'MX$' },
  { code: 'BRL', name: 'Brazilian real', locale: 'pt-BR', note: 'R$' },
  { code: 'ARS', name: 'Argentine peso', locale: 'es-AR', note: 'AR$' },
  { code: 'CLP', name: 'Chilean peso', locale: 'es-CL', note: 'no cents' },
  { code: 'COP', name: 'Colombian peso', locale: 'es-CO', note: 'CO$' },
  { code: 'PEN', name: 'Peruvian sol', locale: 'es-PE', note: 'S/' },

  // Europe
  { code: 'CHF', name: 'Swiss franc', locale: 'de-CH', note: 'CHF' },
  { code: 'NOK', name: 'Norwegian krone', locale: 'nb-NO', note: 'kr' },
  { code: 'SEK', name: 'Swedish krona', locale: 'sv-SE', note: 'kr' },
  { code: 'DKK', name: 'Danish krone', locale: 'da-DK', note: 'kr' },
  { code: 'PLN', name: 'Polish złoty', locale: 'pl-PL', note: 'zł' },
  { code: 'CZK', name: 'Czech koruna', locale: 'cs-CZ', note: 'Kč' },
  { code: 'HUF', name: 'Hungarian forint', locale: 'hu-HU', note: 'Ft' },
  { code: 'RON', name: 'Romanian leu', locale: 'ro-RO', note: 'lei' },

  // Africa
  { code: 'ZAR', name: 'South African rand', locale: 'en-ZA', note: 'R' },
  { code: 'NGN', name: 'Nigerian naira', locale: 'en-NG', note: '₦' },
  { code: 'KES', name: 'Kenyan shilling', locale: 'en-KE', note: 'KSh' },
  { code: 'GHS', name: 'Ghanaian cedi', locale: 'en-GH', note: 'GH₵' },
]

/** Currencies whose smallest unit is the whole unit. */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'IDR'])

/** Gulf dinars and rials are written to three places, not two. */
const THREE_DECIMAL = new Set(['KWD', 'BHD', 'OMR', 'JOD'])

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
  // A dinar keeps its three places whatever the reader asked for; rounding
  // 1.234 to 1 changes the amount, not just the display.
  if (THREE_DECIMAL.has(active.code)) return 3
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
