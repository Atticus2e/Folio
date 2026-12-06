/**
 * The product's voice in one place. Nothing else should spell the name by hand.
 *
 * The storage keys (`daybook.*`) and the backup `app` id stay on the old slug on
 * purpose: they identify data, not the product. Renaming them would strand every
 * book already saved in a browser and every backup already downloaded.
 */
export const BRAND = {
  name: 'Folio',
  /** short, lowercase form used mid-sentence and in file names */
  slug: 'folio',
  /** the small word beside the wordmark */
  descriptor: 'ledger',
  tagline: 'One ledger for home and work.',
  /** the one-line promise under the lockup */
  promise: 'Every figure, on one page.',
  /** personal / business short descriptions for the masthead and onboarding */
  personalLine: 'Money in, money out, and the months ahead.',
  businessLine: 'Revenue, margin and profit — in one book.',
  description:
    'Folio is a planning ledger for a household and a small business — income, costs, profit, budgets and the months ahead, all on one page.',
  supportNote: 'Your book is saved to your Folio account and synced to every device you sign in on.',
} as const

/** Fixed app id in backup files. Historical, do not change. */
export const BACKUP_APP_ID = 'daybook' as const

/** `daybook.book.v1` and friends. Historical, do not change. */
export const STORAGE_PREFIX = 'daybook' as const
