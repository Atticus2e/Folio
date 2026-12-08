# Running Folio's server

**Live now:** <https://folio.hip-viper.workers.dev>

Folio needs one server so a book follows you between devices. It is a single
Cloudflare Worker with a D1 database — both have a free tier that comfortably
covers personal use.

> This deployment belongs to the owner's own Cloudflare account. Because of that,
> assistants working in this project cannot deploy to it or read its database —
> changes go through the Cloudflare dashboard, or a `wrangler deploy` after
> `wrangler login` on a machine with a browser.

## Publish it (no terminal needed)

You already have a deployed Worker at <https://folio.hip-viper.workers.dev>. The
goal of this section is to update **that** Worker when the code changes — not to
create a second one.

### The GitHub route (recommended)

One connection, then every push rebuilds and redeploys by itself.

1. Put this project in a GitHub repository (private is fine).
2. Cloudflare dashboard → **Workers & Pages** → pick the existing `folio` Worker
   → **Settings** → **Build** → **Connect** a Git repository.
3. Choose the repository and branch. Build settings:
   - **Build command:** `bun run build:ci`
   - **Deploy command:** `npx wrangler deploy`
4. Save. The first build starts immediately; later ones run on each push.
5. **Pin the database id first.** Workers & Pages → **D1** → `folio-db` → copy
   its id into the `database_id` field in `wrangler.jsonc`. Without it the deploy
   looks the database up by name, which is slower and can pick the wrong one if a
   second database ever shares the name. With it, the existing database and all
   its books are bound as-is.

The build image has Bun 1.4.4 and reads `packageManager` from `package.json`, so
no version setup is needed. `.node-version` pins Node 24.

### Why `database_id` matters

`wrangler.jsonc` currently names the database but does not pin its id. That is
why a deploy has to look it up by name. Pinning the id makes deploys
deterministic and, more importantly, makes it impossible to bind a *different*
database by accident. Copy it from the dashboard once and it lives in the file.

### Pushing from this workspace (set up once)

This workspace is a git repository. To let an assistant push changes straight to
your GitHub repo — no more download-and-upload:

1. GitHub repo → **Settings** → **Deploy keys** → **Add deploy key**.
2. Paste the public key in `.git-deploy-key.pub`, tick **Allow write access**.
3. Put the repo's SSH URL in a file called `.git-remote`, e.g.
   `git@github.com:your-name/folio.git`.
4. Run `bun run push`. Later changes are a single push; Cloudflare rebuilds.

The private half of the key stays on this machine (gitignored). A deploy key is
limited to one repository and can be revoked from the same settings page.

### Uploading without Git (zip route)

GitHub does not unpack archives. A `.zip` committed to a repo stays a zip, and
the build fails because there is no `package.json` at the root. Unzip first:

1. Download the project and **extract it on your computer** (right-click →
   Extract All on Windows; double-click on macOS).
2. On GitHub: **New repository** → name it `folio` → Private → **Create**.
3. On the empty repo page choose **uploading an existing file**.
4. Open the extracted folder, select everything **except** `android/` and `ios/`,
   and drag it into the browser. Folders keep their structure.
5. Commit. Repeat **Add file → Upload files** with `android/` and `ios/` if you
   want the phone projects in the repo — they are not needed to deploy.

Limits and traps:

- 100 files per upload; a repo accepts as many uploads as you like.
- Never upload `node_modules/` (thousands of files) or `dist/` (rebuilt anyway).
  The downloaded zip already leaves them out.
- `.gitignore` and `.node-version` are hidden files. Enable "show hidden files"
  in your file browser, or the selection will silently skip them.

### The one-command route

`bun run publish` builds and deploys from a terminal already logged in with
`npx wrangler login`. Same Worker, same database, same URL.

## Installing on a phone without the app stores

Folio installs as a web app, for free, with no review:

- **iPhone (Safari):** open the site → Share → **Add to Home Screen**.
- **Android (Chrome):** a small **Install** bar appears at the top, or menu →
  **Install app**.

Once installed it opens full screen from its own icon, keeps its own window, and
updates itself. What it does *not* get: an App Store listing, and iOS may clear
its offline cache if unused for weeks (the book itself lives on the server, so
signing in restores it).

Files that make this work: `public/site.webmanifest` (name, icons, shortcuts,
standalone display), `public/icon-{180,192,512}.png`, a maskable
`icon-512-maskable.png` for Android's cropped icons, and `InstallHint` which
shows the right instruction per platform and stays quiet once dismissed.

## What is free and what is not

| Piece | Free tier | What it means for Folio |
| --- | --- | --- |
| Worker requests | 100,000 a day | Each save, load and sign-in is one request. |
| D1 storage | 5 GB total | A book is a few hundred KB at most. |
| D1 reads/writes | 5M reads, 100k writes a day | A day of heavy editing is a few hundred writes. |

A personal book costs nothing. If Folio ever had thousands of daily users the
limits would matter, but not before.

## Password hashing and Workers

Cloudflare Workers reject PBKDF2 above **100,000 iterations**. Folio hashes at
exactly that ceiling (`PBKDF2_MAX` in `worker/index.ts`). Do not raise it: local
`wrangler dev` and the deployed runtime behave differently here, so an illegal
value only fails in production.

## Google sign-in (optional)

The server verifies Google tokens itself, so no extra service is involved.

1. Go to <https://console.cloud.google.com/apis/credentials>.
2. **Create credentials → OAuth client ID → Web application**.
3. Under **Authorised JavaScript origins** add your published origin, exactly:
   `https://folio.<your-name>.workers.dev` (and `http://localhost:3000` if you
   want it while developing).
4. Copy the client ID — it ends in `.apps.googleusercontent.com`.
5. In the Cloudflare dashboard: **Workers & Pages → folio → Settings → Variables
   and Secrets**, add a **plain text** variable `GOOGLE_CLIENT_ID` with that
   value, and save. Saving creates a new version, so no separate deploy is needed.
   It is public by design: the browser needs it to draw the button.
6. Open the site: the Google button replaces the "not set up" note, and
   `GET /api/config` reports `"google": true`.

Nothing else is required. The client never sees a password or a token secret.

## Password reset email (optional but recommended)

Without a mail provider the reset link is written to the Worker log instead of
being emailed, so "Forgot your password?" looks like it worked but nothing
arrives. One provider key turns it into real email.

1. Make a free account at <https://resend.com> and add the sending domain under
   **Domains** (or use their test domain for a first try, which can only send to
   your own address).
2. **API Keys → Create API Key**. Copy it — it starts with `re_`.
3. Cloudflare dashboard → **Workers & Pages → folio → Settings → Variables and
   Secrets**:
   - Add a **secret** named `RESEND_API_KEY` with the key.
   - Add a **plain text** variable `MAIL_FROM` such as
     `Folio <no-reply@yourdomain.com>`. It must be an address on the domain you
     verified in step 1.
4. Save. The next reset request sends a real email.

What a reset link does: works once, expires after an hour, and signing in
anywhere else is ended when the password changes. Asking twice invalidates the
first link. Google-only accounts get the same "check your email" reply but no
link, because they have no password to reset.

## Connecting the phone apps

The iOS and Android builds load bundled files, so they need the published
address at build time:

```sh
VITE_API_URL=https://folio.<your-name>.workers.dev bun run build:mobile
```

Without that, the native app has no server to talk to and stays on its cached
copy.

## Backups inside the app

Folio checkpoints each book automatically: one after the first meaningful save,
then at most one every six hours, with the newest twelve kept. They are listed in
**Settings → Your data → Backups**, where one can be put back. Replacing a book
first saves a copy of what is there now, so a restore can be undone.

These undo mistakes — a bad import, a cleared book, a sync that replaced one
device's copy. They live in the same D1 database, so they do **not** survive the
database itself being lost. For that, keep an occasional `node
scripts/export-data.mjs` dump somewhere else, or add an R2 bucket and a scheduled
Worker (a separate step).

## Getting your data out

Export a book from **Settings → Your data → Export everything** (one JSON file,
no account needed to read it), or dump the whole database with
`bun run data:export`. The step-by-step route to a plain Cloudflare account, or
off Cloudflare entirely, is in [PORTABILITY.md](PORTABILITY.md).

## Everyday commands

| Task | Command |
| --- | --- |
| Build and publish from a terminal | `bun run publish` |
| Build only (what Cloudflare runs) | `bun run build:ci` |
| Run the server locally | `bun run worker:dev` |
| Apply migrations to the local database | `bun run db:migrate` |
| Export the whole deployed database | `bun run data:export` |

`bun run publish` and `data:export` act on the Cloudflare account you are logged
into. The live site sits in the owner's account, so run these after
`npx wrangler login` on a machine with a browser; otherwise they will error
because they are not authenticated.

The schema also lives in `worker/schema.ts` and is applied automatically, so the
local migration command is only useful when you want the database created ahead
of time.
