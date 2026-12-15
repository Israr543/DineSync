import { test, expect, type Browser, type Page } from '@playwright/test'
import { money } from '../src/lib/core'
import { db } from '../src/server/db'
import { randomUUID } from 'node:crypto'
const snap = async (p: Page, name: string) => {
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: 'tmp/screens/' + name + '.png', animations: 'disabled' })
}
async function login(browser: Browser, role: string) {
  const p = await browser.newPage()
  await p.goto('/login')
  await expect(p.getByLabel('Work email')).toBeEnabled()
  await p.getByLabel('Work email').fill(role + '@dinesync.test')
  await p.getByLabel('Password').fill(process.env.DEMO_PASSWORD!)
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.waitForURL(
    '**/' + (role === 'owner' ? 'dashboard' : role === 'admin' ? 'admin' : 'staff/' + role),
    { timeout: 30000, waitUntil: 'domcontentloaded' },
  )
  return p
}
test.afterAll(() => db.$disconnect())
test('mobile guest, waiter and kitchen settle one real visit', async ({ browser, page }) => {
  await page.goto('/')
  await snap(page, 'home')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap(page, 'mobile-home')
  const branch = await db.branch.findFirstOrThrow({ where: { name: { startsWith: 'F-7' } } })
  const table = await db.table.create({
    data: { name: 'Test ' + randomUUID().slice(0, 5), token: randomUUID(), branchId: branch.id },
  })
  await page.goto('/dine/' + table.token)
  await expect(page.getByText(table.name)).toBeVisible()
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await snap(page, 'menu')
  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Water' }).click()
  await page.getByPlaceholder('Search dishes and drinks').fill('smash')
  await page.getByRole('button', { name: /Double smash/ }).click()
  await page.getByLabel(/Large/).check()
  await page.getByLabel(/Fries/).check()
  await page.getByLabel('Special instructions').fill('No onions')
  await page.getByRole('button', { name: /Add to cart/ }).click()
  await page.getByRole('button', { name: /View cart/ }).click()
  await page.getByRole('button', { name: /Place order/ }).click()
  await expect(page.getByRole('heading', { name: /Order #/ })).toBeVisible()
  const waiter = await login(browser, 'waiter')
  const kitchen = await login(browser, 'kitchen')
  for (const p of [waiter, kitchen]) await p.getByLabel('Branch').selectOption(branch.id)
  await waiter.locator('.tableCard').filter({ hasText: table.name }).click()
  const service = waiter.locator('.box').filter({ hasText: table.name + ' · Water' })
  await service.getByText('Acknowledge').click()
  await service.getByText('Resolve').click()
  await waiter.getByText('Confirm & send').click()
  const ticket = kitchen.locator('article').filter({ hasText: table.name })
  await expect(ticket).toContainText('No onions')
  await ticket.getByText('Start preparation').click()
  await page.getByRole('button', { name: /^Orders/ }).click()
  await expect(page.locator('article .badge').filter({ hasText: 'Preparing' })).toBeVisible()
  await snap(kitchen, 'kitchen')
  await ticket.getByText(/Mark ready/).click()
  await ticket.getByText('Order ready').click()
  await waiter.getByText('Mark served').click()
  await expect(page.locator('article .badge')).toHaveText('Served')
  await page.getByRole('button', { name: 'Bill', exact: true }).click()
  await page.getByLabel('Payment method').selectOption('CARD')
  await page.getByText('Request bill', { exact: true }).click()
  await expect(page.getByText(/Awaiting staff confirmation/)).toBeVisible()
  await snap(waiter, 'waiter')
  waiter.once('dialog', (d) => d.accept())
  await waiter.getByText('Confirm payment & close').click()
  await expect(page.getByText('Payment confirmed')).toBeVisible()
  for (const k of ['overall', 'food', 'service'])
    await page.locator('select[name=' + k + ']').selectOption('5')
  await page.getByText('Submit feedback').click()
  await expect(page.getByText('Thank you for your feedback.')).toBeVisible()
  const visit = await db.diningSession.findFirstOrThrow({
    where: { tableId: table.id },
    include: { feedback: true, bill: { include: { payment: true } }, orders: true },
  })
  expect(visit.bill?.payment?.amount).toBe(142560)
  expect(visit.feedback?.food).toBe(5)
  expect(visit.orders[0].status).toBe('COMPLETED')
  expect((await kitchen.request.get('/api/staff/floor')).status()).toBe(403)
  expect((await page.request.get('/api/staff/floor')).status()).toBe(401)
  expect((await page.request.get('/api/guest/poll?qr=wrong')).status()).toBe(401)
  const impersonation = await kitchen.request.post('/api/staff/settle?branch=' + branch.id, {
    headers: { Origin: process.env.APP_URL! },
    data: { tableId: table.id, visitId: visit.id, status: 'READY' },
  })
  expect(impersonation.status()).toBe(403)
  await kitchen.close()
  await waiter.close()
})
export { login, snap }
test('owner verifies sales, creates a dish and downloads a real table QR', async ({ browser }) => {
  const owner = await login(browser, 'owner')
  await owner.getByLabel('Branch').selectOption({ label: 'F-7, Islamabad' })
  await owner.getByLabel('Date range').selectOption('1')
  await expect(owner.getByText('Today’s revenue')).toBeVisible()
  const branch = await db.branch.findFirstOrThrow({ where: { name: 'F-7, Islamabad' } })
  const today = new Date(new Date(Date.now() + 18000000).toISOString().slice(0, 10) + 'T00:00:00+05:00')
  const actual = await db.payment.aggregate({
    _sum: { amount: true },
    where: {
      bill: { visit: { table: { branchId: branch.id } } },
      refunded: false,
      createdAt: { gte: today },
    },
  })
  await expect(owner.locator('.metrics').first().locator('strong').first()).toHaveText(
    money(actual._sum.amount ?? 0),
  )
  await owner.getByLabel('Date range').selectOption('7')
  await expect(owner.getByText('Settled revenue')).toBeVisible()
  await snap(owner, 'dashboard')
  await owner.getByText('Menu management', { exact: true }).click()
  await owner.getByText('New dish').click()
  const dialog = owner.getByRole('dialog')
  const item = 'Mango lassi ' + randomUUID().slice(0, 6)
  await dialog.getByLabel('Name', { exact: true }).fill(item)
  await dialog.getByLabel('Price in PKR').fill('400')
  await dialog.getByText('Save dish').click()
  await expect(owner.getByText(item)).toBeVisible()
  const row = owner.locator('.menurow').filter({ hasText: item })
  await row.getByText('Edit', { exact: true }).click()
  await dialog.getByLabel('Price in PKR').fill('450')
  await dialog.getByText('Save dish').click()
  await expect(row).toContainText('450')
  owner.once('dialog', (d) => d.accept())
  await row.getByText('Archive').click()
  await expect(row).toHaveCount(0)
  await owner.getByText('Tables & QR').click()
  await owner.getByText('New table').click()
  const table = 'Terrace ' + randomUUID().slice(0, 6)
  await dialog.getByLabel('Name', { exact: true }).fill(table)
  await dialog.getByText('Save table').click()
  await owner.locator('article').filter({ hasText: table }).getByText('View QR').click()
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 720)
  const dl = owner.waitForEvent('download')
  await dialog.getByText('Download PNG').click()
  expect((await dl).suggestedFilename()).toContain('.png')
  await dialog.getByLabel('Close').click()
  await owner.getByText('AI insights').click()
  await expect(owner.getByText(/Prior week backtest/)).toBeVisible()
  expect((await owner.request.get('/api/admin/platform')).status()).toBe(403)
  expect((await owner.request.get('/api/manage/workspace?branch=unassigned')).status()).toBe(403)
  await owner.close()
})
test('admin reviews a demo lead and restrictions follow the branch plan', async ({ page, browser }) => {
  const name = 'Café ' + randomUUID().slice(0, 6)
  await page.goto('/')
  await page.getByText('Request a demo', { exact: true }).first().click()
  await page.getByLabel('Your name').fill('Demo Guest')
  await page.getByLabel('Restaurant or café').fill(name)
  await page.getByLabel('Work email').fill('test@example.org')
  await page.getByText('Send request').click()
  await expect(page.getByText(/Your request has been received/)).toBeVisible()
  const admin = await login(browser, 'admin')
  await expect(admin.getByText(new RegExp(name))).toBeVisible()
  await snap(admin, 'admin')
  const b = await db.branch.findFirstOrThrow({ where: { name: { startsWith: 'Bahria' } } })
  const owner = await login(browser, 'owner')
  const url = '/api/manage/advanced?branch=' + b.id
  const form = admin.locator('form').filter({ hasText: b.name })
  try {
    await form.getByLabel('Plan', { exact: true }).selectOption('STARTER')
    await form.getByText('Apply plan').click()
    await expect.poll(async () => (await owner.request.get(url)).status()).toBe(403)
  } finally {
    await db.subscription.update({ where: { branchId: b.id }, data: { plan: 'PREMIUM' } })
  }
  expect((await owner.request.get(url)).status()).toBe(200)
  await admin.close()
  await owner.close()
})
