import { check, day } from '../lib/core'
import { db } from './db'
const ms = 86400000
export const avg = (v: number[]) =>
  v.length ? Number((v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)) : null
export function forecast(series: { date: string; value: number }[]) {
  if (series.length < 28 || series.filter((x) => x.value > 0).length < 14) return null
  const predict = (data: typeof series, n: number) =>
    Math.round(avg([1, 2, 3].map((w) => data[data.length + n - 7 * w].value))!)
  const past = series.slice(0, -7)
  return {
    next: Array.from({ length: 7 }, (_, i) => ({
      date: day(new Date(series.at(-1)!.date).getTime() + (i + 1) * ms),
      value: predict(series, i),
    })),
    mae: avg(series.slice(-7).map((d, i) => Math.abs(d.value - predict(past, i)))),
  }
}
export function range(p: URLSearchParams) {
  const start = new Date((p.get('from') || day(Date.now())) + 'T00:00:00+05:00')
  const end = new Date(+new Date((p.get('to') || day(Date.now())) + 'T00:00:00+05:00') + ms)
  check(+end > +start && +end - +start <= ms * 366, 'Select 1–366 days', 422)
  return { gte: start, lt: end }
}
function add(map: Record<string, number>, key: string, n = 1) {
  map[key] = (map[key] ?? 0) + n
}
const rank = (d: Record<string, number>) =>
  Object.entries(d)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }))
export async function report(branchId: string, p: URLSearchParams, premium: boolean) {
  const period = range(p),
    span = +period.lt - +period.gte
  const visit = { table: { branchId } }
  const previous = { gte: new Date(+period.gte - span), lt: period.gte }
  const today = new Date(day(Date.now()) + 'T00:00:00+05:00')
  const [payments, prior, orders, tables, requests, feedback, visits, unpaid, history, dishes, recent] =
    await Promise.all([
      db.payment.findMany({
        where: { refunded: false, bill: { visit }, createdAt: period },
        include: {
          bill: {
            include: {
              visit: {
                include: { orders: { where: { status: 'COMPLETED' }, include: { items: true } } },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      db.payment.aggregate({
        where: { bill: { visit }, createdAt: previous, refunded: false },
        _sum: { amount: true },
      }),
      db.order.findMany({ where: { visit, createdAt: period }, include: { history: true } }),
      db.table.findMany({
        where: { branchId, active: true },
        include: { visits: { where: { closedAt: null }, select: { id: true } } },
      }),
      db.serviceRequest.findMany({ where: { visit, createdAt: period, resolvedAt: { not: null } } }),
      db.feedback.findMany({ where: { visit, createdAt: period }, orderBy: { createdAt: 'desc' } }),
      db.diningSession.findMany({ where: { ...visit, createdAt: period, closedAt: { not: null } } }),
      db.bill.findMany({ where: { visit, payment: null } }),
      premium
        ? db.order.findMany({
            where: {
              visit,
              status: { not: 'CANCELLED' },
              createdAt: { gte: new Date(+today - 56 * ms), lt: today },
            },
            select: { createdAt: true },
            orderBy: { createdAt: 'asc' },
          })
        : [],
      db.menuItem.findMany({
        where: { category: { branchId }, archived: false },
        select: { name: true },
      }),
      db.payment.aggregate({
        where: { refunded: false, bill: { visit }, createdAt: { gte: new Date(+today - 29 * ms) } },
        _sum: { amount: true },
      }),
    ])
  const daily: Record<string, number> = Object.create(null),
    hours: Record<string, number> = {},
    categories: Record<string, number> = Object.create(null),
    sales: Record<string, number> = Object.create(null),
    methods: Record<string, number> = {},
    statuses: Record<string, number> = {},
    pairs: Record<string, number> = Object.create(null)
  for (let i = 0; i < span / ms; i++) daily[day(+period.gte + i * ms)] = 0
  for (const d of dishes) sales[d.name] = 0
  let paidOrders = 0,
    revenue = 0
  for (const payment of payments) {
    revenue += payment.amount
    add(daily, day(payment.createdAt), payment.amount)
    add(methods, payment.method, payment.amount)
    for (const order of payment.bill.visit.orders) {
      paidOrders++
      const names = [...new Set(order.items.map((i) => i.name))].sort()
      for (const [index, name] of names.entries())
        for (const other of names.slice(index + 1)) add(pairs, name + ' + ' + other)
      for (const i of order.items) {
        add(sales, i.name, i.quantity)
        add(categories, i.category, i.quantity * i.unitPrice)
      }
    }
  }
  const conf: number[] = [],
    prep: number[] = []
  for (const o of orders) {
    const time = (s: string) => o.history.find((h) => h.status === s)?.createdAt.getTime()
    const c = time('CONFIRMED'),
      a = time('PREPARING'),
      b = time('READY')
    if (c) conf.push((c - +o.createdAt) / 60000)
    if (a && b) prep.push((b - a) / 60000)
    add(hours, String((o.createdAt.getUTCHours() + 5) % 24).padStart(2, '0') + ':00')
    add(statuses, o.status)
  }
  const settled = prior._sum.amount ?? 0
  const live = tables.filter((t) => t.visits.length).length
  const countByDay: Record<string, number> = {}
  for (const o of history) add(countByDay, day(o.createdAt))
  const sequence = Array.from({ length: 56 }, (_, i) => ({
    date: day(+today - (56 - i) * ms),
    value: countByDay[day(+today - (56 - i) * ms)] ?? 0,
  })).filter((x) => history.length && x.date >= day(history[0].createdAt))
  const sorted = rank(sales),
    peak = rank(hours)[0],
    combo = rank(pairs)[0]
  const week = premium
    ? await db.payment.aggregate({
        where: { refunded: false, bill: { visit }, createdAt: { gte: new Date(+today - 6 * ms) } },
        _sum: { amount: true },
      })
    : null
  return {
    revenue,
    orders: orders.length,
    average: paidOrders ? Math.round(revenue / paidOrders) : 0,
    live,
    capacity: tables.length,
    prep: avg(prep),
    rating: avg(feedback.map((f) => f.overall)),
    unpaid: unpaid.reduce((s, b) => s + b.total, 0),
    daily: Object.entries(daily).map(([date, value]) => ({ date, value })),
    hours: rank(hours),
    categories: rank(categories),
    top: sorted.slice(0, 6),
    statuses: rank(statuses),
    transactions: payments
      .slice(0, 6)
      .map((p) => ({ id: p.id, amount: p.amount, createdAt: p.createdAt, method: p.method })),
    alerts: [
      unpaid.length ? unpaid.length + ' unpaid bills' : '',
      orders.some((o) => o.status === 'PENDING' && Date.now() - +o.createdAt > 5 * 60000)
        ? 'Orders waiting longer than five minutes'
        : '',
    ].filter(Boolean),
    advanced: premium
      ? {
          growth: settled ? Math.round(((revenue - settled) * 100) / settled) : null,
          week: week ? (week._sum.amount ?? 0) : 0,
          month: recent._sum.amount ?? 0,
          methods: rank(methods),
          low: sorted.slice(-5).reverse(),
          confirm: avg(conf),
          resolution: avg(requests.map((r) => (+r.resolvedAt! - +r.createdAt) / 60000)),
          duration: avg(visits.map((v) => (+v.closedAt! - +v.createdAt) / 60000)),
          cancel: orders.length ? Math.round((100 * (statuses.CANCELLED ?? 0)) / orders.length) : 0,
          forecast: forecast(sequence),
          history: sequence,
          insights: [
            peak
              ? 'Plan floor cover around ' +
                peak.name +
                ' PKT, the busiest hour with ' +
                peak.value +
                ' orders.'
              : '',
            combo && combo.value >= 2
              ? 'Consider pairing ' +
                combo.name +
                '. Guests chose them together ' +
                combo.value +
                ' times.'
              : '',
            paidOrders >= 10 && sorted.length
              ? 'Review placement for ' +
                sorted.at(-1)!.name +
                ' with ' +
                sorted.at(-1)!.value +
                ' units sold.'
              : '',
          ].filter(Boolean),
        }
      : null,
  }
}
