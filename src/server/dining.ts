import { cookies } from 'next/headers'
import { Method, RequestType, Stage } from '@prisma/client'
import { z } from 'zod'
import { db, transaction, digest, token, type Tx } from './db'
import { access, guestKey, setCookie, audit } from './auth'
import { check, charges, id, note, orderSchema, priceLine, sum, transition } from '../lib/core'
export const menuInclude = {
  where: { archived: false },
  include: {
    groups: {
      include: { options: { orderBy: { createdAt: 'asc' as const } } },
      orderBy: { createdAt: 'asc' as const },
    },
  },
  orderBy: { createdAt: 'asc' as const },
}
export const ticket = {
  items: { include: { modifiers: true } },
  history: { orderBy: { createdAt: 'asc' as const } },
}
export const visitInclude = {
  orders: { orderBy: { number: 'desc' as const }, include: ticket },
  requests: { orderBy: { createdAt: 'desc' as const } },
  bill: { include: { payment: true } },
  feedback: true,
}
const branchInclude = { restaurant: true, subscription: true }
const withTable = { table: { include: { branch: { include: branchInclude } } } }
async function open(t: Tx, tableId: string) {
  const current = await t.diningSession.findFirst({ where: { tableId, closedAt: null } })
  return current || (await t.diningSession.create({ data: { tableId } }))
}
async function guest(t: Tx, qr: string) {
  const raw = (await cookies()).get(guestKey(qr))?.value
  if (!raw) return null
  return (
    await t.guestSession.findFirst({
      where: {
        digest: digest(raw),
        expires: { gt: new Date() },
        visit: {
          table: {
            token: qr,
            active: true,
            branch: { restaurant: { active: true }, subscription: { status: 'ACTIVE' } },
          },
        },
      },
      include: { visit: { include: withTable } },
    })
  )?.visit
}
export async function join(qr: string, fresh = false) {
  const raw = token()
  const result = await transaction(async (t) => {
    const prior = await guest(t, qr)
    if (prior && (!fresh || !prior.closedAt)) return false
    const table = await t.table.findFirst({
      where: {
        token: qr,
        active: true,
        branch: { restaurant: { active: true }, subscription: { status: 'ACTIVE' } },
      },
    })
    check(table, 'This table link is inactive', 404)
    const visit = await open(t, table.id)
    await t.guestSession.create({
      data: { digest: digest(raw), visitId: visit.id, expires: new Date(Date.now() + 43200000) },
    })
    return true
  })
  if (result) await setCookie(guestKey(qr), raw)
  return { ok: true }
}
export async function menu(t: Tx, branchId: string) {
  const categories = await t.menuCategory.findMany({
    where: { branchId },
    include: { items: menuInclude },
    orderBy: { createdAt: 'asc' },
  })
  const ranking = await t.orderItem.groupBy({
    by: ['menuItemId'],
    where: { order: { status: 'COMPLETED', visit: { table: { branchId } } } },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: 'desc' } },
    take: 5,
  })
  return { categories, popular: ranking.map((x) => x.menuItemId) }
}
export async function guestData(qr: string, initial = true) {
  const session = await guest(db, qr)
  check(session, 'Scan your table code to join', 401)
  const { branch, name } = session.table
  const visit = await db.diningSession.findUniqueOrThrow({
    where: { id: session.id },
    include: visitInclude,
  })
  return {
    restaurant: branch.restaurant.name,
    branch: branch.name,
    table: name,
    demo: branch.restaurant.demo,
    taxBps: branch.taxBps,
    serviceBps: branch.serviceBps,
    plan: branch.subscription!.plan,
    visit,
    ...(initial ? await menu(db, branch.id) : {}),
  }
}
export async function place(t: Tx, visitId: string, branchId: string, input: unknown) {
  const data = orderSchema.parse(input)
  const visit = await t.diningSession.findFirst({
    where: { id: visitId, table: { branchId } },
    include: {
      bill: true,
      table: { include: { branch: true } },
      orders: { select: { total: true, status: true } },
    },
  })
  check(visit)
  const previous = await t.order.findUnique({ where: { visitId_key: { visitId, key: data.key } } })
  if (previous) return previous
  check(!visit.closedAt && !visit.bill, 'This bill is already open or closed', 409)
  const items = await t.menuItem.findMany({
    where: { id: { in: data.lines.map((x) => x.id) }, category: { branchId }, archived: false },
    include: { category: true, groups: { include: { options: true } } },
  })
  let minutes = 0
  const rows = data.lines.map((line) => {
    const dish = items.find((i) => i.id === line.id)
    check(dish, 'Dish unavailable', 422)
    minutes = Math.max(minutes, dish.minutes)
    return { ...priceLine(dish, line), category: dish.category.name }
  })
  const totals = charges(
    rows.reduce((s, o) => s + o.quantity * o.unitPrice, 0),
    visit.table.branch,
  )
  check(
    visit.orders.reduce((s, o) => s + o.total, 0) + totals.total < 2100000000,
    'Visit limit reached',
    422,
  )
  return t.order.create({
    data: {
      visitId,
      key: data.key,
      minutes,
      notes: data.notes,
      ...totals,
      items: { create: rows },
      history: { create: { status: 'PENDING' } },
    },
  })
}
export async function request(t: Tx, visitId: string, type: RequestType, method?: Method) {
  if (type === 'Bill') {
    const orders = await t.order.findMany({ where: { visitId, status: { not: 'CANCELLED' } } })
    check(
      orders.length && orders.every((o) => o.status === 'SERVED'),
      'All dishes must be served first',
      409,
    )
    const totals = sum(orders)
    await t.bill.upsert({
      where: { visitId },
      create: { visitId, ...totals, method },
      update: method ? { method } : {},
    })
  }
  const active = await t.serviceRequest.findFirst({
    where: { visitId, type, status: { not: 'RESOLVED' } },
  })
  return active ?? t.serviceRequest.create({ data: { visitId, type } })
}
const rating = z.number().int().min(1).max(5)
export async function guestAction(qr: string, action: string, input: unknown) {
  return transaction(async (t) => {
    const v = await guest(t, qr)
    check(v, 'Visit expired', 401)
    const branch = v.table.branch
    if (action === 'order') return place(t, v.id, branch.id, input)
    check(branch.subscription!.plan !== 'STARTER')
    if (action === 'feedback') {
      check(
        v.closedAt && (await t.payment.findFirst({ where: { bill: { visitId: v.id } } })),
        'Complete your meal first',
        409,
      )
      const data = z
        .object({ overall: rating, food: rating, service: rating, comment: note })
        .parse(input)
      return t.feedback.upsert({
        where: { visitId: v.id },
        create: { visitId: v.id, ...data },
        update: {},
      })
    }
    check(!v.closedAt, 'Visit already closed', 409)
    check(action === 'request')
    const data = z
      .object({ type: z.nativeEnum(RequestType), method: z.nativeEnum(Method).optional() })
      .parse(input)
    return request(t, v.id, data.type, data.method)
  })
}
export async function board(branchId: string | undefined, kitchen: boolean) {
  const a = await access(db, branchId, kitchen ? 'kitchen' : 'floor', 'PROFESSIONAL')
  const tables = await db.table.findMany({
    where: { branchId: a.branch.id, active: true },
    select: {
      id: true,
      name: true,
      capacity: true,
      visits: { where: { closedAt: null }, include: visitInclude },
    },
    orderBy: { name: 'asc' },
  })
  const completed = kitchen
    ? await db.order.findMany({
        where: { visit: { table: { branchId: a.branch.id } }, status: { in: ['SERVED', 'COMPLETED'] } },
        include: { ...ticket, visit: { select: { table: { select: { name: true } } } } },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      })
    : []
  return { ...a, tables, completed }
}
interface PaymentAdapter {
  settle(tx: Tx, billId: string, amount: number, method: Method, staffId: string): Promise<unknown>
}
const simulated: PaymentAdapter = {
  settle: (t, billId, amount, method, staffId) =>
    t.payment.create({ data: { billId, amount, method, staffId } }),
}
export async function settle(t: Tx, visitId: string, staffId: string) {
  const visit = await t.diningSession.findUniqueOrThrow({
    where: { id: visitId },
    include: { orders: true, bill: { include: { payment: true } } },
  })
  if (visit.bill?.payment) return { ok: true }
  const bill = visit.bill
  check(
    bill?.method &&
      !visit.closedAt &&
      visit.orders.every((o) => ['SERVED', 'CANCELLED'].includes(o.status)) &&
      sum(visit.orders).total === bill.total,
    'Choose a payment method and serve all orders first',
    409,
  )
  await simulated.settle(t, bill.id, bill.total, bill.method, staffId)
  for (const o of visit.orders.filter((o) => o.status === 'SERVED'))
    await t.order.update({
      where: { id: o.id },
      data: { status: 'COMPLETED', history: { create: { status: 'COMPLETED' } } },
    })
  await t.serviceRequest.updateMany({
    where: { visitId, status: { not: 'RESOLVED' } },
    data: { status: 'RESOLVED', resolvedAt: new Date(), waiterId: staffId },
  })
  await t.diningSession.update({ where: { id: visitId }, data: { closedAt: new Date() } })
  return { ok: true }
}
export async function operate(branchId: string, action: string, body: unknown) {
  const p = z
    .object({
      tableId: id,
      visitId: id.optional(),
      orderId: id.optional(),
      itemId: id.optional(),
      requestId: id.optional(),
      status: z.nativeEnum(Stage).optional(),
      reason: note,
      method: z.nativeEnum(Method).optional(),
    })
    .parse(body)
  return transaction(async (t) => {
    const kitchen =
      action === 'item' || (action === 'stage' && (p.status === 'PREPARING' || p.status === 'READY'))
    const a = await access(t, branchId, kitchen ? 'kitchen' : 'floor', 'PROFESSIONAL')
    const table = await t.table.findFirst({ where: { id: p.tableId, branchId, active: true } })
    check(table)
    await audit(t, a.userId, branchId, action, p.orderId ?? p.requestId ?? table.id)
    if (action === 'open') return open(t, table.id)
    const v = await t.diningSession.findFirst({ where: { id: id.parse(p.visitId), tableId: table.id } })
    check(v)
    if (action === 'settle') return settle(t, v.id, a.userId)
    check(!v.closedAt, 'Visit is closed', 409)
    if (action === 'manual') return place(t, v.id, branchId, body)
    if (action === 'bill') return request(t, v.id, 'Bill', p.method)
    if (action === 'close') {
      check(
        !(await t.order.count({ where: { visitId: v.id, status: { not: 'CANCELLED' } } })),
        'Settle all orders before closing',
        409,
      )
      await t.serviceRequest.updateMany({
        where: { visitId: v.id },
        data: { status: 'RESOLVED', resolvedAt: new Date() },
      })
      return t.diningSession.update({ where: { id: v.id }, data: { closedAt: new Date() } })
    }
    if (action === 'service') {
      const r = await t.serviceRequest.findFirst({ where: { id: id.parse(p.requestId), visitId: v.id } })
      check(r && r.status !== 'RESOLVED', 'Request already resolved', 409)
      return t.serviceRequest.update({
        where: { id: r.id },
        data: {
          status: r.status === 'OPEN' ? 'ACKNOWLEDGED' : 'RESOLVED',
          waiterId: a.userId,
          resolvedAt: r.status === 'OPEN' ? null : new Date(),
        },
      })
    }
    const o = await t.order.findFirst({
      where: { id: id.parse(p.orderId), visitId: v.id },
      include: { items: true },
    })
    check(o)
    if (action === 'item') {
      check(o.status === 'PREPARING' && o.items.some((i) => i.id === p.itemId))
      return t.orderItem.update({ where: { id: p.itemId }, data: { ready: true } })
    }
    check(action === 'stage' && p.status)
    transition(a.role, o.status, p.status, p.reason)
    if (p.status === 'READY')
      check(
        o.items.every((i) => i.ready),
        'Mark every dish ready first',
        409,
      )
    return t.order.update({
      where: { id: o.id },
      data: { status: p.status, history: { create: { status: p.status, reason: p.reason || null } } },
    })
  })
}
