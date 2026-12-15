import { it, expect } from 'vitest'
import { charges, priceLine, transition, can, entitled, split, sum, orderSchema } from '../src/lib/core'
it('calculates charges in paisa, rounding once for each component', () => {
  expect(charges(9999, { taxBps: 500, serviceBps: 300 })).toEqual({
    subtotal: 9999,
    tax: 500,
    service: 300,
    total: 10799,
  })
  expect(split(100, 3)).toEqual([34, 33, 33])
  expect(() => split(0, 0)).toThrow()
  expect(sum([{ status: 'CANCELLED', ...charges(10, { taxBps: 0, serviceBps: 0 }) }]).total).toBe(0)
})
it('uses only catalogue prices and rejects missing, forged and duplicate modifiers', () => {
  const d = {
    id: 'dish',
    name: 'Pizza',
    available: true,
    price: 500,
    minutes: 15,
    groups: [
      { name: 'Size', required: true, multiple: false, options: [{ id: 'x', name: 'L', price: 50 }] },
    ],
  }
  const line = { id: 'dish', choices: ['x'], quantity: 2, notes: '', price: 1 }
  expect(priceLine(d, line).unitPrice).toBe(550)
  for (const choices of [[], ['x', 'x'], ['f']])
    expect(() => priceLine(d, { ...line, choices })).toThrow()
  expect(orderSchema.safeParse({ lines: [{ ...line, quantity: -1 }] }).success).toBe(false)
})
it('enforces operational roles, transitions and tiers', () => {
  expect(can('MANAGER', 'owner')).toBe(false)
  expect(entitled('PROFESSIONAL', 'PREMIUM')).toBe(false)
  expect(entitled('PREMIUM', 'STARTER')).toBe(true)
  expect(() => transition('WAITER', 'PENDING', 'CONFIRMED')).not.toThrow()
  expect(() => transition('KITCHEN', 'CONFIRMED', 'PREPARING')).not.toThrow()
  expect(() => transition('WAITER', 'PREPARING', 'READY')).toThrow()
  expect(() => transition('KITCHEN', 'PENDING', 'READY')).toThrow()
  expect(() => transition('OWNER', 'PENDING', 'COMPLETED')).toThrow()
  expect(() => transition('WAITER', 'PENDING', 'CANCELLED', '')).toThrow()
})
