#!/usr/bin/env node
/**
 * Export the whole Folio database to a dated .sql file in ./backups.
 *
 * This is the data half of leaving: it contains every account, session and book,
 * so the books survive even if the app is never run again. Passwords and session
 * tokens are stored only as PBKDF2/ SHA-256 hashes, so the dump does not hand out
 * usable logins.
 *
 *   node scripts/export-data.mjs            # the deployed database
 *   node scripts/export-data.mjs --local    # the one wrangler dev uses
 */

import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const local = process.argv.includes('--local')

const now = new Date()
const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
  now.getDate(),
).padStart(2, '0')}`
const output = join(root, 'backups', `folio-${local ? 'local-' : ''}${stamp}.sql`)

mkdirSync(join(root, 'backups'), { recursive: true })

const args = ['wrangler', 'd1', 'export', 'DB', '--output', output]
if (local) args.push('--local')
else args.push('--remote')

console.log(`Exporting ${local ? 'local' : 'deployed'} database to ${output}`)
execFileSync('npx', args, { cwd: root, stdio: 'inherit' })
console.log('\nDone. The file holds every account, session and book.')
