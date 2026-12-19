import { it, expect, afterAll } from 'vitest'
import { db, transaction } from '../src/server/db'
import { place, request, settle } from '../src/server/dining'
import { randomUUID } from 'node:crypto'
afterAll(() => db.$disconnect())
it.skipIf(!process.env.DATABASE_URL?.split('?')[0].endsWith('_test'))(
  'isolates tenants and makes retries safe from order through settlement',
  async () => {
    const branch = await db.branch.findFirstOrThrow({ include: { tables: true, members: true } })
    const dish = await db.menuItem.findFirstOrThrow({
      where: { category: { branchId: branch.id } },
      include: { groups: { include: { options: true } } },
    })
    const table = await db.table.create({
      data: { name: randomUUID(), branchId: branch.id, token: randomUUID(), visits: { create: {} } },
      include: { visits: true },
    })
    const visit = table.visits[0].id
    const input = {
      key: randomUUID(),
      lines: [
        {
          id: dish.id,
          quantity: 1,
          choices: dish.groups.filter((g) => g.required).map((g) => g.options[0].id),
        },
      ],
    }
    const other = await db.restaurant.create({
      data: { name: 'Isolation test', branches: { create: { name: 'Other' } } },
      include: { branches: true },
    })
    await expect(transaction((t) => place(t, visit, other.branches[0].id, input))).rejects.toThrow(
      'Access denied',
    )
    const run = () => transaction((t) => place(t, visit, branch.id, input))
    const [order, copy] = await Promise.all([run(), run()])
    expect(order.id).toBe(copy.id)
    await expect(transaction((t) => request(t, visit, 'Bill', 'CARD'))).rejects.toThrow()
    await db.order.update({ where: { id: order.id }, data: { status: 'SERVED' } })
    await transaction((t) => request(t, visit, 'Bill', 'CARD'))
    expect(await db.payment.count({ where: { bill: { visitId: visit } } })).toBe(0)
    const pay = () => transaction((t) => settle(t, visit, branch.members[0].userId))
    await Promise.all([pay(), pay()])
    expect(await db.payment.count({ where: { bill: { visitId: visit }, amount: order.total } })).toBe(1)
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('COMPLETED')
    await db.branch.delete({ where: { id: other.branches[0].id } })
    await db.restaurant.delete({ where: { id: other.id } })
  },
)
