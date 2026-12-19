import { z } from 'zod'
import { hash } from 'bcryptjs'
import { Plan, Stage, SubscriptionState } from '@prisma/client'
import QRCode from 'qrcode'
import { check, id, Problem, entitled } from '../lib/core'
import { access, identity, audit, password } from './auth'
import { menu, ticket } from './dining'
import { db, transaction, token } from './db'
import { range, report } from './analytics'
const name = z.string().trim().min(1).max(90)
const email = z.string().trim().email().toLowerCase().max(200)
const price = z.number().int().min(0).max(5000000)
const option = z.object({ name, price })
const group = z.object({
  name,
  required: z.boolean(),
  multiple: z.boolean(),
  options: z.array(option).min(1).max(12),
})
const dish = z.object({
  categoryId: id,
  name,
  description: z.string().max(500),
  price: price.min(100),
  minutes: z.number().int().min(1).max(240),
  image: z.number().int().min(0).max(8),
  spice: z.number().int().min(0).max(3),
  allergens: z.string().max(150),
  veg: z.boolean(),
  featured: z.boolean(),
  available: z.boolean(),
  groups: z.array(group).max(8),
})
const ref = z.object({ id: id.optional() })
const userFields = { id: true, email: true, name: true, active: true, mustReset: true } as const
export async function platform() {
  const u = await identity()
  check(u.platform)
  const [restaurants, plans, leads, orders] = await Promise.all([
    db.restaurant.findMany({
      include: { branches: { include: { subscription: true, _count: { select: { tables: true } } } } },
      orderBy: { createdAt: 'desc' },
    }),
    db.subscriptionPlan.findMany({ orderBy: { monthly: 'asc' } }),
    db.demoRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    db.order.count(),
  ])
  return { restaurants, plans, leads, orders }
}
async function adminWrite(action: string, input: unknown) {
  return transaction(async (t) => {
    const u = await identity(t)
    check(u.platform)
    const key = ref.parse(input).id
    await audit(t, u.id, null, 'platform.' + action, key)
    if (action === 'restaurant') {
      const d = z
        .object({ name, branch: name, email, password, owner: name, plan: z.nativeEnum(Plan) })
        .parse(input)
      const restaurant = await t.restaurant.create({ data: { name: d.name } })
      const branch = await t.branch.create({
        data: {
          name: d.branch,
          restaurantId: restaurant.id,
          subscription: { create: { plan: d.plan } },
        },
      })
      await t.user.create({
        data: {
          name: d.owner,
          email: d.email,
          hash: await hash(d.password, 12),
          mustReset: true,
          memberships: { create: { role: 'OWNER', branchId: branch.id, restaurantId: restaurant.id } },
        },
      })
    } else if (action === 'activate') {
      const { active } = z.object({ active: z.boolean() }).parse(input)
      await t.restaurant.update({ where: { id: id.parse(key) }, data: { active } })
    } else if (action === 'plan') {
      const data = z
        .object({ plan: z.nativeEnum(Plan), status: z.nativeEnum(SubscriptionState) })
        .parse(input)
      await t.subscription.update({
        where: { branchId: id.parse(key) },
        data: { ...data, requested: null },
      })
    } else throw new Problem('Unknown operation', 404)
    return { ok: true }
  })
}
export async function orderList(branchId: string, p: URLSearchParams, csv = false) {
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .parse(p.get('page') || 1)
  const q = (p.get('q') || '').trim().slice(0, 80)
  const status = p.get('status') ? z.nativeEnum(Stage).parse(p.get('status')) : undefined
  const where = {
    visit: { table: { branchId, id: p.get('table') || undefined } },
    createdAt: range(p),
    status,
    ...(q
      ? {
          OR: [
            { items: { some: { name: { contains: q, mode: 'insensitive' as const } } } },
            ...(/^#?\d{1,9}$/.test(q) ? [{ number: Number(q.replace('#', '')) }] : []),
          ],
        }
      : {}),
  }
  const rows = await db.order.findMany({
    where,
    include: {
      ...ticket,
      visit: { include: { table: { select: { name: true } }, bill: { include: { payment: true } } } },
    },
    orderBy: { number: 'desc' },
    take: csv ? 5000 : 15,
    skip: csv ? 0 : (page - 1) * 15,
  })
  const count = await db.order.count({ where })
  return { rows, count, page }
}
export async function workspace(branchId: string | undefined) {
  const a = await access(db, branchId)
  const tables = await db.table.findMany({
    where: { branchId: a.branch.id },
    include: {
      visits: {
        where: { closedAt: null },
        select: {
          id: true,
          createdAt: true,
          orders: { select: { number: true, status: true, total: true } },
          requests: { where: { status: { not: 'RESOLVED' } }, select: { type: true } },
        },
      },
    },
    orderBy: { name: 'asc' },
  })
  const staff =
    a.role === 'OWNER'
      ? await db.restaurantMembership.findMany({
          where: { branchId: a.branch.id },
          include: { user: { select: userFields } },
        })
      : []
  const activity =
    a.role === 'OWNER'
      ? await db.auditLog.groupBy({
          by: ['userId'],
          where: { branchId: a.branch.id },
          _count: true,
          _max: { createdAt: true },
        })
      : []
  const feedback =
    a.sub.plan === 'STARTER'
      ? []
      : await db.feedback.findMany({
          where: { visit: { table: { branchId: a.branch.id } } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
  const plans = await db.subscriptionPlan.findMany({ orderBy: { monthly: 'asc' } })
  return {
    ...a,
    tables,
    staff,
    activity,
    feedback,
    plans,
    ...(await menu(db, a.branch.id)),
    base: process.env.APP_URL || 'http://localhost:3000',
  }
}
async function manageWrite(action: string, branchId: string, input: unknown) {
  return transaction(async (t) => {
    const owner = ['staff', 'settings', 'upgrade', 'branch'].includes(action)
    const a = await access(
      t,
      branchId,
      owner ? 'owner' : 'manage',
      action === 'branch' ? 'PREMIUM' : 'STARTER',
    )
    const { restaurantId } = a.branch
    const key = ref.parse(input).id
    await audit(t, a.userId, branchId, action, key)
    if (action === 'category') {
      const data = z.object({ name }).parse(input)
      if (key) await t.menuCategory.update({ where: { id: key, branchId }, data })
      else await t.menuCategory.create({ data: { branchId, ...data } })
    } else if (action === 'removeCategory') {
      await t.menuCategory.delete({ where: { id: id.parse(key), branchId, items: { none: {} } } })
    } else if (action === 'dish') {
      const { groups, ...data } = dish.parse(input)
      check(await t.menuCategory.findFirst({ where: { id: data.categoryId, branchId } }))
      const create = groups.map(({ options, ...g }) => ({ ...g, options: { create: options } }))
      if (key)
        await t.menuItem.update({
          where: { id: key, category: { branchId } },
          data: { ...data, groups: { deleteMany: {}, create } },
        })
      else await t.menuItem.create({ data: { ...data, groups: { create } } })
    } else if (action === 'archive') {
      await t.menuItem.update({
        where: { id: id.parse(key), category: { branchId } },
        data: { archived: true, available: false },
      })
    } else if (action === 'table') {
      const data = z
        .object({ name, capacity: z.number().int().min(1).max(100), active: z.boolean() })
        .parse(input)
      if (key) {
        if (!data.active)
          check(
            !(await t.diningSession.count({
              where: { tableId: key, table: { branchId }, closedAt: null },
            })),
            'Close the active visit first',
            409,
          )
        await t.table.update({ where: { id: key, branchId }, data })
      } else await t.table.create({ data: { branchId, token: token(), ...data } })
    } else if (action === 'settings') {
      const bps = z.number().int().min(0).max(5000)
      await t.branch.update({
        where: { id: branchId },
        data: z.object({ name, taxBps: bps, serviceBps: bps }).parse(input),
      })
    } else if (action === 'branch') {
      const d = z.object({ name }).parse(input)
      await t.branch.create({
        data: {
          name: d.name,
          restaurantId,
          subscription: { create: { plan: 'PREMIUM' } },
          members: { create: { userId: a.userId, restaurantId, role: 'OWNER' } },
        },
      })
    } else if (action === 'upgrade') {
      const { plan } = z.object({ plan: z.nativeEnum(Plan) }).parse(input)
      check(!entitled(a.sub.plan, plan), 'Select a higher plan', 422)
      await t.subscription.update({ where: { branchId }, data: { requested: plan } })
    } else if (action === 'staff') {
      const d = z
        .object({
          name,
          email,
          role: z.enum(['MANAGER', 'WAITER', 'KITCHEN']),
          active: z.boolean(),
          branchId: id,
          password: password.optional(),
        })
        .parse(input)
      check(a.branches.some((b) => b.id === d.branchId))
      const credentials = d.password ? { hash: await hash(d.password, 12), mustReset: true } : {}
      if (key) {
        const m = await t.restaurantMembership.findFirst({
          where: {
            id: key,
            branchId,
            restaurantId,
            role: { not: 'OWNER' },
            user: { platform: false, memberships: { every: { restaurantId, role: { not: 'OWNER' } } } },
          },
        })
        check(m && m.userId !== a.userId)
        await t.user.update({
          where: { id: m.userId },
          data: { name: d.name, email: d.email, ...credentials, sessions: { deleteMany: {} } },
        })
        await t.restaurantMembership.update({
          where: { id: key },
          data: { role: d.role, branchId: d.branchId, active: d.active },
        })
      } else {
        check(credentials.hash, 'A temporary password is required', 422)
        await t.user.create({
          data: {
            name: d.name,
            email: d.email,
            hash: credentials.hash,
            mustReset: true,
            memberships: {
              create: { branchId: d.branchId, role: d.role, restaurantId, active: d.active },
            },
          },
        })
      }
    } else throw new Problem('Unknown operation', 404)
    return { ok: true }
  })
}
export async function management(
  scope: string,
  action: string,
  branch: string | undefined,
  p: URLSearchParams,
  write: boolean,
  input: unknown,
) {
  if (scope === 'admin') return write ? adminWrite(action, input) : platform()
  check(scope === 'manage', 'Unknown resource', 404)
  if (write) return manageWrite(action, id.parse(branch), input)
  if (action === 'workspace') return workspace(branch)
  const a = await access(db, branch, 'manage', action === 'advanced' ? 'PREMIUM' : 'STARTER')
  const b = a.branch.id
  if (action === 'report' || action === 'advanced') return report(b, p, a.sub.plan === 'PREMIUM')
  if (action === 'orders') return orderList(b, p)
  if (action === 'csv') {
    const { rows } = await orderList(b, p, true)
    const quote = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"'
    const csv = [
      'Order,Time UTC,Table,Status,PKR,Payment',
      ...rows.map((o) =>
        [
          o.number,
          o.createdAt.toISOString(),
          o.visit.table.name,
          o.status,
          o.total / 100,
          o.visit.bill?.payment?.method ?? '',
        ]
          .map(quote)
          .join(','),
      ),
    ].join('\r\n')
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="orders.csv"',
      },
    })
  }
  if (action === 'qr') {
    const table = await db.table.findFirst({ where: { id: id.parse(p.get('id')), branchId: b } })
    check(table)
    const png = await QRCode.toBuffer(
      (process.env.APP_URL || 'http://localhost:3000') + '/dine/' + table.token,
      { width: 720, margin: 4 },
    )
    return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } })
  }
  throw new Problem('Unknown operation', 404)
}
