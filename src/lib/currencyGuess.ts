/**
 * Guessing a starting currency from where a visitor is.
 *
 * This is a *starting point*, never a setting the app keeps overriding. It runs
 * once, for a reader who has not chosen a currency, and is forgotten the moment
 * they do.
 *
 * The country comes from Cloudflare's `cf.country` on the request — no prompt,
 * no permission, no location API. It is the country the network is registered
 * in, so a VPN or a corporate gateway can be wrong; that is why it is only a
 * suggestion.
 */

/** Country (ISO 3166-1 alpha-2) → currency code. Only where it is unambiguous. */
const COUNTRY_CURRENCY: Record<string, string> = {
  // Gulf and Middle East
  AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR',
  JO: 'JOD', IL: 'ILS', EG: 'EGP', MA: 'MAD', TR: 'TRY', LB: 'USD',
  // Europe
  GB: 'GBP', IE: 'EUR', FR: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR', PT: 'EUR',
  NL: 'EUR', BE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR', SK: 'EUR', SI: 'EUR',
  EE: 'EUR', LV: 'EUR', LT: 'EUR', LU: 'EUR', MT: 'EUR', CY: 'EUR', HR: 'EUR',
  CH: 'CHF', LI: 'CHF', NO: 'NOK', SE: 'SEK', DK: 'DKK', IS: 'EUR',
  PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'EUR', RS: 'EUR',
  // Asia and the Pacific
  IN: 'INR', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'INR', SG: 'SGD', MY: 'MYR',
  ID: 'IDR', PH: 'PHP', TH: 'THB', VN: 'VND', CN: 'CNY', HK: 'HKD', MO: 'HKD',
  TW: 'TWD', JP: 'JPY', KR: 'KRW', AU: 'AUD', NZ: 'NZD', MV: 'USD',
  // The Americas
  US: 'USD', CA: 'CAD', MX: 'MXN', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP',
  PE: 'PEN', EC: 'USD', PA: 'USD', SV: 'USD', GT: 'USD', CR: 'USD',
  // Africa
  ZA: 'ZAR', NG: 'NGN', KE: 'KES', GH: 'GHS',
}

/**
 * Picks a currency for a country, or null when there is no confident answer.
 * A missing country (local development, an obscure network) gets the default.
 */
export function currencyForCountry(country: string | null | undefined): string | null {
  if (!country) return null
  const code = COUNTRY_CURRENCY[country.toUpperCase()]
  return code ?? null
}

/** True when the visitor's own locale already names a currency we offer. */
export function currencyForLocale(locale: string, offered: string[]): string | null {
  try {
    // `Intl.Locale.prototype.region` is the clean read; fall back to splitting
    // "en-AE" by hand where it is missing.
    const region = (new Intl.Locale(locale) as { region?: string }).region ?? locale.split('-')[1]
    const code = currencyForCountry(region)
    return code && offered.includes(code) ? code : null
  } catch {
    return null
  }
}
