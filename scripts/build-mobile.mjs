#!/usr/bin/env node
/**
 * Builds the web app, points it at the Folio server, and copies it into the iOS
 * and Android projects.
 *
 * The native web view loads bundled files, so relative `/api` requests have no
 * origin to reach. VITE_API_URL is therefore required — without it the app opens
 * on its cached copy and can never sync.
 *
 *   node scripts/build-mobile.mjs https://folio.example.workers.dev
 *   FOLIO_API_URL=https://folio.example.workers.dev node scripts/build-mobile.mjs
 *
 * The address is remembered in .folio-api-url so repeat builds need no argument.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const remember = join(root, '.folio-api-url')

const arg = process.argv[2] ?? process.env.FOLIO_API_URL ?? ''
let url = arg.trim()

if (!url && existsSync(remember)) {
  url = readFileSync(remember, 'utf8').trim()
  if (url) console.log(`Using the saved server address: ${url}`)
}

if (!url) {
  console.error(
    [
      'A server address is needed.',
      '',
      '  bun run build:mobile https://folio.example.workers.dev',
      '',
      'The native app loads bundled files, so it cannot guess where the server is.',
    ].join('\n'),
  )
  process.exit(1)
}

if (!/^https?:\/\//.test(url)) {
  console.error(`That does not look like a URL: ${url}`)
  process.exit(1)
}
url = url.replace(/\/+$/, '')

// Fail early with a clear message rather than shipping an app that cannot sync.
const probe = `${url}/api/health`
console.log(`Checking ${probe} …`)
try {
  const response = await fetch(probe, { signal: AbortSignal.timeout(10_000) })
  const body = await response.json().catch(() => null)
  if (!response.ok || body?.ok !== true) {
    console.error(`The server answered ${response.status} but not like Folio. Check the address.`)
    process.exit(1)
  }
  console.log('Server answered correctly.')
} catch (error) {
  console.error(`Could not reach ${probe} — ${error instanceof Error ? error.message : error}`)
  console.error('Build anyway with FOLIO_SKIP_CHECK=1 if you know the server is up.')
  if (!process.env.FOLIO_SKIP_CHECK) process.exit(1)
}

writeFileSync(remember, url + '\n')

console.log(`\nBuilding with VITE_API_URL=${url}`)
execFileSync('bun', ['run', 'build'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_API_URL: url },
})

console.log('\nCopying into the native projects')
execFileSync('npx', ['cap', 'sync'], { cwd: root, stdio: 'inherit' })

console.log(`\nDone. Both native apps now talk to ${url}.`)
