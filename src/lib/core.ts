import { z } from 'zod'
import type { Role, Stage, Plan } from '@prisma/client'
export class Problem extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message)
  }
}
export function check(value: unknown, message = 'Access denied', code = 403): asserts value {
  if (!value) throw new Problem(message, code)
}
export const id = z.string().min(1).max(100)
export const note = z.string().trim().max(350).default('')
export const orderSchema = z.object({
  key: z.string().uuid(),
  notes: note,
  lines: z
    .array(
      z.object({
        id,
        quantity: z.number().int().min(1).max(20),
        choices: z.array(id).max(20),
        notes: note,
      }),
    )
    .min(1)
    .max(25),
})
export type CartLine = z.infer<typeof orderSchema>['lines'][number]
export type Dish = {
  id: string
  name: string
  price: number
  available: boolean
  minutes: number
  groups: {
    name: string
    required: boolean
    multiple: boolean
    options: { id: string; name: string; price: number }[]
  }[]
}
export function priceLine(dish: Dish, line: CartLine) {
  check(dish.available && dish.id === line.id, 'This item is unavailable', 409)
  const modifiers = dish.groups.flatMap((g) => {
    const choices = g.options.filter((o) => line.choices.includes(o.id))
    check(
      (!g.required || choices.length > 0) && (g.multiple || choices.length <= 1),
      'Check ' + g.name,
      422,
    )
    return choices.map((o) => ({ name: g.name + ' · ' + o.name, price: o.price }))
  })
  check(modifiers.length === line.choices.length, 'Invalid or duplicate option', 422)
  return {
    menuItemId: dish.id,
    name: dish.name,
    quantity: line.quantity,
    notes: line.notes,
    unitPrice: dish.price + modifiers.reduce((s, m) => s + m.price, 0),
    modifiers: { create: modifiers },
  }
}
export function charges(subtotal: number, b: { taxBps: number; serviceBps: number }) {
  const tax = Math.round((subtotal * b.taxBps) / 10000),
    service = Math.round((subtotal * b.serviceBps) / 10000)
  check(subtotal + tax + service <= 2000000000, 'Please split this order', 422)
  return { subtotal, tax, service, total: subtotal + tax + service }
}
export function split(amount: number, n: number) {
  check(Number.isInteger(n) && n >= 1 && n <= 50, 'Use 1–50 people', 422)
  return Array.from({ length: n }, (_, i) => Math.floor(amount / n) + (i < amount % n ? 1 : 0))
}
export const stages = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED'] as const
export const titles: Record<Stage, string> = {
  PENDING: 'Pending confirmation',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Preparing',
  READY: 'Ready to serve',
  SERVED: 'Served',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}
export const tiers: Plan[] = ['STARTER', 'PROFESSIONAL', 'PREMIUM']
export function entitled(plan: Plan, need: Plan) {
  return tiers.indexOf(plan) >= tiers.indexOf(need)
}
export function can(role: Role, area: 'floor' | 'kitchen' | 'manage' | 'owner') {
  return (
    role === 'OWNER' ||
    (area !== 'owner' &&
      (role === 'MANAGER' ||
        (area === 'floor' && role === 'WAITER') ||
        (area === 'kitchen' && role === 'KITCHEN')))
  )
}
export function transition(role: Role, from: Stage, to: Stage, reason = '') {
  const kitchen = to === 'PREPARING' || to === 'READY'
  check(can(role, kitchen ? 'kitchen' : 'floor'))
  const allowed: Partial<Record<Stage, Stage[]>> = {
    PENDING: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['PREPARING'],
    PREPARING: ['READY'],
    READY: ['SERVED'],
  }
  check(allowed[from]?.includes(to), 'This order has changed. Refresh and try again.', 409)
  if (to === 'CANCELLED') check(reason.trim(), 'Explain why the order cannot be prepared', 422)
}
export function sum(
  orders: { subtotal: number; tax: number; service: number; total: number; status: string }[],
) {
  return orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce(
      (s, o) => ({
        subtotal: s.subtotal + o.subtotal,
        tax: s.tax + o.tax,
        service: s.service + o.service,
        total: s.total + o.total,
      }),
      { subtotal: 0, tax: 0, service: 0, total: 0 },
    )
}
export const money = (n: number) =>
  'PKR ' +
  (n / 100).toLocaleString('en-PK', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })
export const clock = (d: Date | string) =>
  new Date(d).toLocaleTimeString('en-US', {
    timeZone: 'Asia/Karachi',
    hour: 'numeric',
    minute: '2-digit',
  })
export const day = (d: Date | string | number) =>
  new Date(new Date(d).getTime() + 18000000).toISOString().slice(0, 10)
export const elapsed = (d: Date | string) =>
  Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000))
export const rolePath = (role: string) =>
  role === 'ADMIN'
    ? '/admin'
    : role === 'WAITER'
      ? '/staff/waiter'
      : role === 'KITCHEN'
        ? '/staff/kitchen'
        : '/dashboard'
