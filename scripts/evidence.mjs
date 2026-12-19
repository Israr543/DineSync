import 'dotenv/config'
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const root = 'http://localhost:31080'
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROME ? 'chrome' : undefined })
const out = 'tmp/evidence'
mkdirSync(out, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await p.goto(root + '/login')
  await p.getByLabel('Work email').fill('waiter@dinesync.test')
  await p.getByLabel('Password').fill(process.env.DEMO_PASSWORD)
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.waitForURL('**/staff/waiter')
  await p.getByText('Dining floor').waitFor()
  await p.getByText('Table 01', { exact: true }).first().click()
  await p.screenshot({ path: out + '/floor.png' })
  console.log('Production waiter dashboard connected')
  const k = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await k.goto(root + '/login')
  await k.getByLabel('Work email').fill('kitchen@dinesync.test')
  await k.getByLabel('Password').fill(process.env.DEMO_PASSWORD)
  await k.getByRole('button', { name: 'Sign in' }).click()
  await k.waitForURL('**/staff/kitchen')
  await k.getByText('Kitchen display').waitFor()
  await k.screenshot({ path: out + '/kitchen.png' })
  const g = await browser.newPage({
    viewport: { width: 1680, height: 1250 },
    httpCredentials: {
      username: 'admin',
      password: process.env.GRAFANA_PASSWORD,
      origin: 'http://localhost:31081',
    },
  })
  const auth = await g.request.post('http://localhost:31081/login', {
    data: { user: 'admin', password: process.env.GRAFANA_PASSWORD },
  })
  if (!auth.ok()) throw Error('Grafana login ' + auth.status())
  await g.goto(
    'http://localhost:31081/d/dinesync/service-health?orgId=1&from=now-10m&to=now&refresh=10s&kiosk',
  )
  await g.waitForTimeout(4500)
  console.log(g.url(), (await g.locator('body').innerText()).slice(0, 240))
  await g.screenshot({ path: out + '/check.png' })
  await g.getByText('API requests / second', { exact: true }).first().waitFor({ timeout: 60000 })
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 20000))
    await g.screenshot({ path: out + '/grafana.png', fullPage: true })
    console.log('Dashboard captured at ' + (i + 1) * 20 + ' seconds')
  }
} finally {
  await browser.close()
}
