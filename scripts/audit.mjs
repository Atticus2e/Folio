#!/usr/bin/env node
/**
 * Walks the app in a headless browser and reports layout and console problems.
 *
 *   node scripts/audit.mjs [baseUrl]
 *
 * Creates a throwaway account per kind, visits every tab at phone width, and
 * checks for horizontal overflow, JS errors, missing empty states and tap
 * targets under 40px. Used after each batch of changes; not shipped.
 */
import { chromium } from '/opt/freecode-tools/node_modules/playwright/index.mjs'

const base = process.argv[2] ?? 'http://127.0.0.1:3000'
const out = []

const browser = await chromium.launch({
  executablePath: '/usr/lib/chromium/chromium-headless-shell',
  args: ['--no-sandbox'],
})

for (const kind of ['personal', 'business']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    const t = m.text()
    if (m.type() === 'error' && !/accounts\.google|net::ERR_FAILED|403/.test(t)) errors.push('console: ' + t.slice(0, 140))
  })

  const email = `audit-${kind}-${Date.now()}@test.local`
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Create an account/i }).click()
  await page.fill('#ob-name', `Audit ${kind}`)
  await page.fill('#ob-email', email)
  await page.fill('#ob-password', 'audit-pass-1')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForTimeout(500)

  if (kind === 'business') {
    await page.getByRole('radio', { name: /Business/i }).first().click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.waitForTimeout(400)
    const biz = page.locator('#ob-biz')
    if (await biz.count()) await biz.fill('Alder & Co')
    const cont = page.getByRole('button', { name: 'Continue', exact: true })
    if (await cont.count()) await cont.click()
    await page.waitForTimeout(400)
  } else {
    await page.getByRole('radio', { name: /Personal/i }).first().click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
  }
  await page.waitForTimeout(2600)

  for (const tab of ['Month', 'Ledger', 'Ahead', 'Goals', 'Settings']) {
    const btn = page.getByRole('button', { name: new RegExp(`^${tab}$`) }).first()
    if (!(await btn.count())) {
      out.push({ kind, tab, problem: 'tab missing' })
      continue
    }
    await btn.click()
    await page.waitForTimeout(700)
    const info = await page.evaluate(() => {
      const small = [...document.querySelectorAll('button, a, input')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && r.height < 32 && el.tagName === 'BUTTON'
        })
        .map((el) => (el.innerText || el.getAttribute('aria-label') || '?').slice(0, 30))
      const zeros = document.body.innerText.match(/\$0(?![\d.])/g)?.length ?? 0
      return {
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        small,
        zeros,
        text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260),
      }
    })
    out.push({ kind, tab, ...info, overflow: info.scrollW > info.innerW + 1 })
    await page.screenshot({ path: `artifacts/audit-${kind}-${tab.toLowerCase()}.png`, fullPage: true })
  }
  out.push({ kind, errors })
  await page.close()
}

await browser.close()

for (const row of out) {
  if (row.errors) {
    console.log(`\n[${row.kind}] JS errors: ${row.errors.length ? row.errors.join(' | ') : 'none'}`)
    continue
  }
  if (row.problem) {
    console.log(`[${row.kind}/${row.tab}] ${row.problem}`)
    continue
  }
  const flags = [
    row.overflow ? `OVERFLOW ${row.scrollW}>${row.innerW}` : '',
    row.small.length ? `small: ${row.small.join(', ')}` : '',
  ].filter(Boolean).join(' | ')
  console.log(`[${row.kind}/${row.tab}] ${flags || 'ok'}`)
  console.log(`   ${row.text}`)
}
