# Project notes

## Folio — one ledger for home and work
- The product is **Folio** (formerly Daybook, briefly Kept). Name, slug, tagline and support copy live in `src/lib/brand.ts` (`BRAND`); read from it instead of hardcoding a name. The wordmark is `src/components/Wordmark.tsx` (mark + display-face name + tiny "ledger" descriptor); favicon and touch icon are `public/mark.svg`; meta/OG/Twitter tags are in `index.html`.
- **Do not rename storage keys or the backup app id.** localStorage stays `daybook.book.v1`, `daybook.workspace.v1`, `daybook.settings.v1`; backups keep `app: 'daybook'` (`BACKUP_APP_ID`). They identify saved data, not the brand — renaming would strand existing books and backups. Backup *filenames* do use the new slug (`folio-YYYY-MM-DD.json`).

## Household and business ledger
- React 19 + Vite 8 + Tailwind 4 + shadcn-style primitives. Package manager: **bun** (bun.lock). Dev on port 3000.
- Financial logic lives in `src/lib/finance.ts` and must stay pure: `summaryFor`, `projection`, `balanceAt`, `goalStatus`, `monthLines`.
- Cash balance reflects income minus spending only. Goal contributions are **earmarks**, not withdrawals, so they reduce "free after goals" but never `net`.
- Recurring rules expand into every month from `startMonth`, with monthly/quarterly/annual frequency.
- Data is persisted per account under `daybook.book.v1:<accountId>`; a pre-account `daybook.book.v1` book is adopted by the first account via `adoptLegacyBook`. No backend. `seedBook()` supplies the sample household and `seedBusinessBook()` the sample business.
- Design direction: a printed household ledger, ruled rows rather than cards; one bold element (the large cash figure) and quiet everything else.
- Six **styles**, not colour schemes: each changes type, corner language, rule weight and density as well as palette. Folio deliberately calm — no paper grain, no grid texture, only a single soft background wash per style, and hero figures capped at 4.2rem. The picker groups them Light (Ledger, Almanac, Console, Daylight) and Dark (Afterhours, Ember). Defined in the `[data-theme=…]` blocks in `src/style.css`; Ledger is the default (Newsreader, hairlines, 3px corners), Almanac is the warm printed edition (Fraunces, 12px frames, grain), Afterhours is the first night edition (Space Grotesk, mint on near-black), Console is the instrument panel (Jost + JetBrains Mono, cobalt, graph grid), Daylight is the stark white studio sheet (Instrument Serif, black + burnt orange), Ember is the warm night edition (Newsreader, espresso paper, amber figures).

## Settings, styles and money format
- Settings live in `src/lib/settings.ts`, persisted at `daybook.settings.v1` (`{version:1, theme, currency, hideCents, reduceMotion, household}`). The field is still named `theme` for storage compatibility, but the UI calls these **styles**. `loadSettings` merges over `DEFAULT_SETTINGS`, so new fields are safe to add.
- Styles are **Ledger / Almanac / Afterhours / Console / Daylight / Ember**, applied by `data-theme` on `<html>`. `ThemeShortcut` cycles all six in that order. `LEGACY_THEMES` maps the old `paper`/`linen`/`dusk` ids onto the current three, so saved settings from earlier builds still load.
- Never hardcode a colour or font in a component. Use the `--db-*` tokens in `src/style.css` (`--db-paper`, `--db-ink`, `--db-pine`, `--db-chart-*`, `--db-forest-*`, plus `--db-font-display/body/mono`, `--db-surface-rule`, `--db-card-radius`, `--db-track-height`, `--db-card-shadow`, `--db-body-size`). Tailwind reads colours through the `@theme inline` block (`bg-card`, `text-ink`, `border-hair`, `bg-pine`, …).
- Cards and dialogs carry `.panel` / `.panel-dialog` so each style can restyle their weight, radius and shadow in one place. The style picker cards use `.style-card` / `.style-preview`; big figures use `.hero-figure` / `.hero-figure-sm` so each style sets its own size and letter-spacing.
- `tone="dark"` charts are drawn on the pine/forest panel and paint with `--db-forest-ink` / `--db-forest-rule`, never with the style's light-on-dark colour, or the line disappears in a light style.
- `applySettingsToDocument` also flips `color-scheme` and the `<meta name="theme-color">`; call it in `main.tsx` before first paint to avoid a flash of Ledger when a dark style is saved. Console and Daylight are light even though Console looks cool-toned — don't mark Console `dark: true`.
- `--db-bar-muted` controls the income bar/legend tone; dark styles raise it to 42% so the bars don't disappear against the paper.
- Texture is intentionally absent (Almanac's noise and Console's graph grid were removed for legibility). If you re-add any, keep it under ~3% opacity and behind body content only.
- Google Fonts (Newsreader, Fraunces with SOFT/WONK axes, Hanken Grotesk, Space Grotesk, Jost, JetBrains Mono, Instrument Serif, Inter, IBM Plex Mono) are loaded in `index.html`. Fraunces needs those axes in the URL or the Almanac display face loses its character.
- Currency is **display-only relabelling**. `src/lib/format.ts` is the single source of truth (`money`, `smartMoney`, `smartSigned`, `compactMoney`, `currencySymbol`, `configureMoney`). All money rendering must import from `@/lib/finance` (which re-exports) or `@/lib/format`.
- `configureMoney(code, hideCents)` mutates a module singleton, so it must run before the first format call — `main.tsx` and `App.tsx` both call it. JPY formats with zero decimals.
- Changing currency asks for confirmation (`SettingsView`) and does not convert. Reset book keeps appearance settings; Reset all clears the book *and* restores `DEFAULT_SETTINGS`.
- `html.reduce-motion` disables the `settle` entrance animations and long transitions; the OS `prefers-reduced-motion` query is also honoured.
- Money in the ledger keeps exact cents (`smartMoney`); the Hide cents option only affects whole-total figures.

## Accounts and onboarding
- Accounts are local browser profiles in `daybook.workspace.v1` (`{version, accounts[], activeId, lastEmail}`). Each account has its own book key. Passwords are salted SHA-256 (`salt` + `passwordHash`) — never plaintext.
- Onboarding (`src/components/Onboarding.tsx`) is welcome → identify → needs → (business) → review. Email sign-up is 4 steps; a Google profile skips identity, so it is 3. `hasAccounts` switches the first screen to sign-in with an "Add another account" link.
- Google sign-in uses Google Identity Services with `VITE_GOOGLE_CLIENT_ID`. The ID token is decoded locally (`decodeGoogleCredential`); no server verification. Without the env var the button is disabled with an explanatory note.
- Account kind is `personal | business`. Business profiles carry `{name, model, tracksCogs, targetMargin}` in the account. Switching kind in Settings asks for confirmation, keeps the book and does not reseed it.
- Business terms: revenue, cost of sales, gross profit, running costs, net profit, owner drawings (excluded from running costs, included in cash out), gross/net margin, target net margin, suggested owner draw, revenue needed to hit the target. `src/lib/business.ts` holds the maths and category lists; per-line direct cost is `Entry.cogs` / `Recurring.cogs`, assumed zero when absent.
- Tab labels: personal This month / Ledger / The year ahead / Goals / Settings; business swaps This month for the business dashboard and Goals for Plans. `App.tsx` maps both "this month" tabs through one `view` slot.

## Backups
- `src/lib/backup.ts` exports `makeBackup`, `downloadBackup` and `parseBackup`. A backup is `{app:'daybook', version:1, exportedAt, book, settings}` saved as `daybook-YYYY-MM-DD.json`.
- `parseBackup` also accepts a bare `Book` (older/hand-made files), fills missing `recurring`/`budgets`/`incomeFlex`, and returns typed errors instead of throwing. Restored settings go through `normalizeSettings`, which validates theme, currency and household and coerces booleans.
- Restore replaces the whole book and applies the file's settings; the confirmation-free path is deliberate because the user picked the file, but reset paths still confirm.

## Accounts and sync (2026-12)
- Accounts and books now live on a Worker + D1 (`worker/index.ts`, `wrangler.jsonc`,
  `worker/migrations/`). The browser keeps only a bearer token (`folio.session.v1`)
  and a cached copy of the book (`folio.book.v1:<accountId>`) for instant open.
- Passwords are hashed server-side with PBKDF2; session tokens are stored hashed.
  Never reintroduce a local password store.
- Saves are revision-checked. A 409 returns the server's book and the UI asks which
  copy to keep — do not silently overwrite in either direction.
- `dist/` is the Worker asset dir and must exist before `wrangler dev`/`deploy`.
  Native builds need `VITE_API_URL` pointing at the deployed Worker origin.

## Publishing
- One path: Publish in the workspace panel (Worker + D1 on freecode.page).
  `bun run publish` exists for terminal use.
- The Worker creates its own tables (`worker/schema.ts`) on first API request, so
  no migration step is needed after publishing. Keep it in sync with
  `worker/migrations/`.
- `GOOGLE_CLIENT_ID` is a plain Worker variable, not a secret, and is served by
  `GET /api/config` so the client never bakes it into a build.
- Native builds need `VITE_API_URL=https://<worker origin>` at build time.

## Portability (2026-12)
- Backups are version 2 and carry the account (`name`, `kind`, `business`) as well
  as the book and settings. `parseBackup` still accepts version 1 files and bare
  books; do not drop those branches.
- `PORTABILITY.md` is the leaving guide: data export, plain Cloudflare deploy, and
  why the Worker needs no rewrite to move. Keep its commands true.
- `scripts/export-data.mjs` (`bun run data:export`) dumps the whole D1 database to
  `backups/*.sql`. `backups/` is git-ignored and holds personal data.
- `wrangler.jsonc` now pins `database_id` (bb83236e-…) for `folio-db`. A fresh
  clone pointing at another account must change it; `wrangler d1 create folio-db`
  prints the replacement.

## Testing in a browser (2026-12)
- Playwright's browsers are NOT installed, but a headless Chromium is at
  `/usr/lib/chromium/chromium-headless-shell` (also `$FREECODE_CHROMIUM_PATH`).
  Launch it with `chromium.launch({ executablePath: '/usr/lib/chromium/chromium-headless-shell', args: ['--no-sandbox'] })`
  using `/opt/freecode-tools/node_modules/playwright`.
- Onboarding kind choices are `role="radio"` buttons, not buttons — select them by
  role in tests.
- The preview must run `wrangler dev` (not `vite`) or `/api/*` 404s.

## Workers runtime limits (learned the hard way)
- `crypto.subtle` PBKDF2 **fails above 100,000 iterations** on Workers with
  "iteration counts above 100000 are not supported". `wrangler dev` does NOT
  catch it — it only throws in production, so always smoke-test signup against
  the deployed URL, not just locally.
- Hash format is `pbkdf2$<iterations>$<base64url hash>`. Rows at an unsupported
  count verify as `'legacy'`: PBKDF2 cannot be split across calls, so they can
  only be reset, never checked. `verifyPasswordHash` returns
  `'ok' | 'wrong' | 'legacy'`; callers must handle all three.
- `npx wrangler deploy --temporary` deploys to a throwaway Cloudflare account and
  prints a claim URL. Useful when the Publish tool is down; claim it or redeploy
  to a real account for anything durable.

## The live deployment is not ours (2026-12)
- Live site: https://folio.hip-viper.workers.dev, in the owner's own Cloudflare
  account. `wrangler` in this workspace is not authenticated to it, so
  `wrangler deploy` and `wrangler d1 export --remote` will fail here BY DESIGN.
  Do not "fix" that by deploying to a temporary account — that creates a second
  site with a separate database.
- Route production changes through the dashboard, or through a machine where the
  owner ran `wrangler login`. Local `wrangler dev` remains fine for testing.
- `GOOGLE_CLIENT_ID` is a plain text variable set in the Cloudflare dashboard,
  not a secret and not a build-time Vite value.

## Google button gotcha (2026-12)
- `google.accounts.id.renderButton(node, ...)` draws into a node that must
  already be in the document. Rendering the holder only when state === 'ready'
  leaves the ref null on mount, so nothing is ever drawn and the screen shows a
  blank gap. Keep the holder always mounted (see `src/components/GoogleButton.tsx`).
- renderButton also draws nothing (and does not throw) when the page origin is
  not an authorised JavaScript origin for the client ID. The component waits and
  falls back to an explanatory note instead of blank space.
- `.dev.vars` holds `GOOGLE_CLIENT_ID` for local runs of `wrangler dev`; it is
  gitignored. The value is public, but never put a secret there.

## Deploying (2026-12)
- The live Worker `folio` belongs to the owner's Cloudflare account. Nothing in
  this workspace is authenticated to it, so deploys happen either from the
  dashboard's Git connection or from the owner's machine after `wrangler login`.
- `wrangler.jsonc` carries `GOOGLE_CLIENT_ID` as a plain `var` so a deploy cannot
  drop it. It is public (served by `/api/config`).
- Workers Builds: build command `bun run build:ci`, deploy `npx wrangler deploy`.
  Build image ships Bun 1.4.4 and honours `packageManager`; `.node-version` pins
  Node 24. Root `wrangler.jsonc` is the single config, so no `--config` is needed.
- A clean copy of the repo (no `node_modules`, `dist`, `.dev.vars`) builds with
  both `bun install --frozen-lockfile` and `npm install`, so either package
  manager in CI works.
- `database_id` is still absent from `wrangler.jsonc`; pin it from the dashboard
  to make deploys deterministic.

## Google button width (2026-12)
- `google.accounts.id.renderButton` draws an iframe at a **pixel** width we pass,
  and it will not shrink. A hardcoded 340 overflowed the card (324 at 390px
  viewport) and looked off-centre. The component now measures `frame.current`
  and redraws on `ResizeObserver`, capped at 400px.
- Verified: button and slot edges match at 360/390/768/1200px.
- The preview checker blocks `accounts.google.com`, so the fallback button (which
  is `w-full`, same as "Create an account") is what appears there. In a real
  browser the real button loads; it just logs a 403 because localhost is not an
  authorised JS origin.

## New books start empty (2026-12)
- `emptyBook()` in `src/lib/finance.ts` is what a new account gets. Sample data
  used to be seeded into every account and uploaded on first sync, so real users
  opened their own ledger and saw the demo groceries.
- Samples are opt-in: Settings → "Fill with sample figures" (`store.loadSample`).
  Clearing is a separate row (`store.resetToEmpty`) so the two cannot be confused.
- `looksLikeSampleBook()` compares descriptions/amounts/categories as a multiset
  and is used ONLY for a hint in Settings, never to delete anything.
- **Bug fixed:** `flush` closed over the render's `cache.book`, so an action that
  replaced the whole book (reset, load samples, restore) queued the OLD book and
  the save overwrote the new one. `latest` ref now holds the newest book and every
  `setCache` goes through `setCacheSafe`.

## Pushing to GitHub (2026-12)
- The workspace is a git repo whose `origin` is `git@github.com:Atticus2e/Folio.git`
  (recorded in `.git-remote`, gitignored). Auth uses a **deploy key** at
  `~/.ssh/folio_deploy` (public half in `.git-deploy-key.pub`, write access on the
  repo). Nothing else in the workspace is authenticated to GitHub.
- `bun run push` stages, commits with a message, and pushes the current branch.
  Cloudflare rebuilds from `main` and the live site updates in about a minute.
- The repo was created by web uploads, so it also carries `android/`, `ios/` and
  `store-assets/`. Keep them: they are the phone projects. Do not "replace" the
  repo with a fresh tree — that would delete them.

## Bank import and offline (done)

- `src/lib/import.ts` reads bank CSVs: detects delimiter, header row and columns
  from content plus header names, handles DMY/MDY, `1.234,56`, `(45.00)`, debit
  and credit columns, and a DEBIT/CREDIT `Type` column. `detectMapping` returns
  a mapping the reader can correct in the UI.
- `src/components/ImportDialog.tsx` is the three-step flow (pick → map → review).
  Duplicates are filtered by `fingerprint(date, description, amount)`, so
  importing the same file twice adds nothing. Bulk add is `store.addEntries`.
- Imported lines land in one of two categories chosen at review time (default
  Other / Other income, or Overhead / Sales for a business book).
- `public/sw.js` caches only the shell; `/api/` is never intercepted. Verified by
  killing the server, not by emulated offline. `registerOfflineShell` skips dev
  and the native shell.
- `onReconnect` (src/lib/offline.ts) retries an unsaved book on `online` and on
  tab focus; `store.retry` bumps `edition`, which re-runs the load effect.
- The masthead's old hardcoded "Saved to your account" was removed; only
  `SyncBadge` reports status now.
- Recurring rules take `skipped: string[]` (YYYY-MM), honoured by
  `recurringAmountIn`, toggled by Skip/Skipped on the Ahead rows.
- Ledger search has an All months toggle; group headings show the right month.
- Deleting a line offers Undo for 8 seconds (App.tsx holds the removed entry).

## Currencies (2026-12)
- `CURRENCIES` in `src/lib/format.ts` holds 50 codes, grouped in the select by
  region (common three, Gulf/Middle East, Asia-Pacific, Americas, Europe,
  Africa). AED is present as requested. `locale` sets punctuation and symbol
  position, so keep it accurate when adding one.
- `ZERO_DECIMAL` (JPY, KRW, VND, CLP, IDR) and `THREE_DECIMAL` (KWD, BHD, OMR,
  JOD) override the two-place default. A dinar always shows three places: 1.234
  rounded to 1 is a different amount, not a display choice.
- The Settings select shows `CODE — Name (symbol)`, so a code like AED is
  recognisable without knowing it.

## Starting currency (2026-12)
- `GET /api/config` returns `country` from `request.cf.country` (Cloudflare).
  Nothing else uses it; it exists only to suggest a first currency.
- `src/lib/currencyGuess.ts` maps country → currency (`COUNTRY_CURRENCY`) and
  falls back to the browser locale via `navigator.language`.
- `Root` in `src/main.tsx` adopts a guess once, only when
  `!settings.currencyChosen` and the currency is still the default. Picking a
  currency in Settings sets `currencyChosen: true`, and the guess never runs
  again — a restored backup keeps the distinction.
- No permission prompt is used, by design: geolocation asks the reader to trust
  the app before it has shown them anything, and a wrong guess costs one tap.
- A VPN or corporate gateway can give the wrong country; that is why this is a
  suggestion and not a setting.

## Recurring bills marked paid (2026-12)
- `Book.payments?: RecurringPayment[]` links a rule+month to the entry that
  recorded the payment. Optional, so older books stay valid.
- `store.payRecurring` writes the entry and the link in one update;
  `unpayRecurring` removes both, returning the bill to the plan.
- `monthLines` and `summaryFor` both skip a rule that `paymentFor` reports as
  paid, so paying never counts the bill twice.
- The ledger relabels the payment entry as the bill and shows "✓ Paid";
  clicking it undoes the payment. The row badge is a sibling of the row button,
  never inside it — a button inside a button swallows its own clicks.

## Password reset (2026-12)
- `worker/passwordReset.ts` holds `POST /api/auth/forgot` and
  `POST /api/auth/reset`. Codes are 32 random bytes, stored only as SHA-256,
  single use, 60 minutes, and one live code per account (asking again replaces
  the old link).
- The forgot reply is identical for unknown addresses, Google accounts and real
  accounts, so the form cannot be used to discover who has an account.
- Resetting deletes every session for that account.
- Delivery is Resend when `RESEND_API_KEY` is set; otherwise the link is logged
  by the Worker and never appears in the HTTP response.
- Client: "Forgot your password?" on the sign-in form (`Onboarding`, step
  `forgot`), and `/#/reset?code=…` renders `ResetPasswordPage` before any session
  check in `main.tsx`. The code is dropped from the address when the password is
  changed, so a refresh cannot replay a used link.
- Errors are JSON `{ error }` like the rest of the API; the client wrapper reads
  that field and a text body would lose the reason.

## Automatic backups (2026-12)
- `worker/backups.ts`: a checkpoint of the whole book is written after a save,
  at most one every 6 hours (`SNAPSHOT_EVERY_HOURS`), newest 12 kept (`KEEP`).
- Empty books are skipped. Every account saves an empty book once at signup;
  keeping it would make the only checkpoint a blank page and restoring would
  look like data loss. A `before-restore` safety copy is exempt and may be empty.
- `POST /api/backups/restore` copies the old document into `books`, keeps the
  revision climbing, and snapshots the outgoing book first — so a restore is
  itself undoable, and a stale device still gets a 409 instead of overwriting.
- Checkpoints live in D1 (same database). They undo mistakes, not the loss of the
  database; `scripts/export-data.mjs` is still the off-site copy.
- Settings → Your data → Backups lists them and restores, then reloads the page
  so the app reads the replaced book and its new revision from the server.

## Schema creation must stay idempotent (2026-12)
- `ensureSchema` used to run the CREATE statements only when the `accounts` table
  was missing, so a table added later (backups) was never created on an existing
  database and those endpoints answered 500. It now runs every statement on the
  first request per isolate; all are `IF NOT EXISTS`, so this is a cheap no-op
  and new tables appear on old databases.
