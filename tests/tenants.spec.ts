import 'dotenv/config'
import { test, request, type APIRequestContext } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
test('tenant isolation, temporary passwords, staff revocation and suspension', async () => {
  const root = 'http://localhost:3110'
  if (!process.env.DATABASE_URL?.endsWith('_test')) throw Error('Test only')
  const actor = () => request.newContext({ baseURL: root + '/api/', extraHTTPHeaders: { Origin: root } })
  const admin = await actor(),
    a = await actor(),
    b = await actor(),
    employee = await actor(),
    guest = await actor()
  const post = async (ctx: APIRequestContext, path: string, data: object, status = 200) => {
    const r = await ctx.post(path, { data })
    assert.equal(r.status(), status, path + ' returned ' + r.status())
    return r.json()
  }
  const get = async (ctx: APIRequestContext, path: string, status = 200) => {
    const r = await ctx.get(path)
    assert.equal(r.status(), status, path + ' returned ' + r.status())
    return r.json()
  }
  const stamp = randomBytes(5).toString('hex'),
    pass = randomBytes(12).toString('hex'),
    password = randomBytes(15).toString('hex')
  const email = stamp + '@example.test',
    worker = 'team' + email
  try {
    await post(admin, 'login', { email: 'admin@dinesync.test', password: process.env.DEMO_PASSWORD })
    await post(a, 'login', { email: 'owner@dinesync.test', password: process.env.DEMO_PASSWORD })
    await post(admin, 'admin/restaurant', {
      email,
      name: 'Isolated ' + stamp,
      owner: 'Owner',
      branch: 'Test',
      password: pass,
      plan: 'PROFESSIONAL',
    })
    assert.equal((await post(b, 'login', { email, password: pass })).reset, true)
    await get(b, 'manage/workspace', 401)
    await post(b, 'password', { current: pass, next: password })
    await post(b, 'login', { email, password })
    const branch = (await get(b, 'manage/workspace')).branch
    const own = await get(a, 'manage/workspace')
    const query = '?branch=' + branch.id
    await get(a, 'manage/workspace' + query, 403)
    await get(b, 'manage/orders?branch=' + own.branch.id, 403)
    await get(b, 'manage/advanced' + query, 403)
    await post(b, 'manage/archive' + query, { id: own.categories[0].items[0].id }, 409)
    await post(b, 'manage/table' + query, { name: 'First', capacity: 2, active: true })
    const table = (await get(b, 'manage/workspace')).tables[0]
    await get(a, 'manage/qr?branch=' + own.branch.id + '&id=' + table.id, 403)
    await post(guest, 'guest/join?qr=' + table.token, {})
    await get(guest, 'guest/poll?qr=' + own.tables[0].token, 401)
    const record = {
      name: 'Team',
      email: worker,
      role: 'WAITER',
      password: pass,
      active: true,
      branchId: branch.id,
    }
    await post(b, 'manage/staff' + query, { ...record, role: 'ADMIN' }, 422)
    await post(b, 'manage/staff' + query, record)
    const member = (await get(b, 'manage/workspace')).staff.find(
      (m: { user: { email: string } }) => m.user.email === worker,
    )
    await post(employee, 'login', { email: worker, password: pass })
    await post(employee, 'password', { current: pass, next: password })
    await post(employee, 'login', { email: worker, password })
    await get(employee, 'staff/floor' + query)
    await get(employee, 'staff/kitchen' + query, 403)
    await get(employee, 'manage/workspace' + query, 403)
    await post(b, 'manage/staff' + query, {
      ...record,
      id: member.id,
      password: undefined,
      active: false,
    })
    await get(employee, 'staff/floor' + query, 401)
    await post(admin, 'admin/activate', { id: branch.restaurantId, active: false })
    await get(b, 'manage/workspace' + query, 403)
    await get(guest, 'guest/menu?qr=' + table.token, 401)
    console.log(
      'PASS · two independent tenants, cross-tenant menu and QR denial, guest isolation, forced password reset, staff role checks, access revocation, plan gating, suspension',
    )
  } finally {
    for (const ctx of [admin, a, b, employee, guest]) await ctx.dispose()
  }
})
