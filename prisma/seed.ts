import 'dotenv/config'
import { PrismaClient, Role, Stage, Method, type Prisma } from '@prisma/client'
import { hash } from 'bcryptjs'
import { randomBytes, randomUUID } from 'node:crypto'
import { charges, day, stages } from '../src/lib/core'
const db = new PrismaClient()
const catalogue = [
  [
    'Burgers',
    'Double smash|Crispy chicken|Mushroom melt|Jalapeño beef|Garden burger',
    'Toasted brioche, crunchy lettuce, pickles and house sauce',
    890,
    16,
    'Wheat, egg, dairy',
  ],
  [
    'Pizza',
    'Basil margherita|Smoked tikka pizza|Fajita pizza|Four cheese|Garden pizza',
    'Stone-baked sourdough, crushed tomato and fresh mozzarella',
    1190,
    20,
    'Wheat, dairy',
  ],
  [
    'Pasta',
    'Rosé penne|Chicken Alfredo|Arrabbiata|Basil pesto|Mushroom linguine',
    'Pasta tossed to order with garlic, olive oil and parmesan',
    950,
    15,
    'Wheat, dairy, nuts',
  ],
  [
    'BBQ',
    'Chicken tikka|Seekh kebab|Malai boti|Reshmi kebab|Beef boti',
    'Charcoal grilled with fresh lime, onions and mint chutney',
    790,
    22,
    'Dairy',
  ],
  [
    'Pakistani',
    'Chicken biryani|Chicken karahi|Mutton karahi|Beef pulao|Daal makhani',
    'Slow cooked with toasted spices, fresh coriander and ginger',
    850,
    19,
    'Dairy',
  ],
  [
    'Beverages',
    'Mint lemonade|Iced latte|Peach cooler|Cold coffee|Lime soda',
    'Served chilled over ice',
    320,
    5,
    '',
  ],
  [
    'Desserts',
    'Skillet brownie|Fudge sundae|Chocolate lava cake|Brownie bites|Walnut brownie',
    'Rich dark chocolate, vanilla cream and a dusting of cocoa',
    480,
    9,
    'Wheat, dairy, egg, nuts',
  ],
] as const
let state = 53098
function rand(n: number) {
  state = (state * 16807) % 2147483647
  return Math.floor((state / 2147483647) * n)
}
const shift = (date: Date, n: number) => new Date(+date + n * 60000)
async function seed() {
  if (process.env.DEMO_MODE !== 'true' || (process.env.DEMO_PASSWORD?.length ?? 0) < 12)
    throw Error('Set DEMO_MODE=true and a local DEMO_PASSWORD of at least 12 characters')
  if (await db.restaurant.findFirst({ where: { demo: true } })) {
    console.log('Demo already installed. Run db:reset on a disposable database to recreate.')
    return
  }
  if (await db.user.count()) throw Error('Refusing to seed a populated database')
  const password = await hash(process.env.DEMO_PASSWORD!, 12)
  await db.$transaction(
    async (t) => {
      const r = await t.restaurant.create({ data: { name: 'The Urban Fork', demo: true } })
      await t.subscriptionPlan.createMany({
        data: [
          { code: 'STARTER', monthly: 299900 },
          { code: 'PROFESSIONAL', monthly: 599900 },
          { code: 'PREMIUM', monthly: 999900 },
        ],
        skipDuplicates: true,
      })
      const users = []
      for (const role of ['ADMIN', ...Object.values(Role)])
        users.push(
          await t.user.create({
            data: {
              name: {
                ADMIN: 'Zara Malik',
                OWNER: 'Ayesha Khan',
                MANAGER: 'Omer Raza',
                WAITER: 'Sara Ali',
                KITCHEN: 'Hassan Noor',
              }[role]!,
              email: role.toLowerCase() + '@dinesync.test',
              hash: password,
              platform: role === 'ADMIN',
            },
          }),
        )
      for (const name of ['F-7, Islamabad', 'Bahria Town, Rawalpindi']) {
        const b = await t.branch.create({
          data: { name, restaurantId: r.id, subscription: { create: { plan: 'PREMIUM' } } },
        })
        for (const [i, role] of Object.values(Role).entries())
          await t.restaurantMembership.create({
            data: { role, restaurantId: r.id, branchId: b.id, userId: users[i + 1].id },
          })
        const tables = []
        for (let n = 1; n <= 10; n++)
          tables.push(
            await t.table.create({
              data: {
                branchId: b.id,
                name: 'Table ' + String(n).padStart(2, '0'),
                capacity: [2, 4, 4, 6, 8][n % 5],
                token: randomBytes(32).toString('base64url'),
              },
            }),
          )
        const dishes = []
        for (const [
          index,
          [category, names, description, price, minutes, allergens],
        ] of catalogue.entries()) {
          const cat = await t.menuCategory.create({ data: { branchId: b.id, name: category } })
          for (const [i, name] of names.split('|').entries()) {
            const cold = index === 5,
              sweet = index === 6
            const groups = [
              {
                name: 'Size',
                required: true,
                multiple: false,
                options: {
                  create: [
                    { name: 'Regular', price: 0 },
                    { name: 'Large', price: cold ? 10000 : 25000 },
                  ],
                },
              },
              {
                name: 'Extras',
                required: false,
                multiple: true,
                options: {
                  create: cold
                    ? [{ name: 'Extra ice', price: 0 }]
                    : sweet
                      ? [{ name: 'Extra scoop', price: 15000 }]
                      : [
                          { name: 'Fries', price: 18000 },
                          { name: 'House dip', price: 6000 },
                        ],
                },
              },
            ]
            if (index < 5)
              groups.push({
                name: 'Spice',
                required: false,
                multiple: false,
                options: { create: ['Mild', 'Medium', 'Hot'].map((name) => ({ name, price: 0 })) },
              })
            const dish = await t.menuItem.create({
              data: {
                categoryId: cat.id,
                name,
                description,
                minutes,
                allergens: cold && i % 2 ? 'Dairy' : allergens,
                veg:
                  index >= 5 ||
                  /Garden|Daal|margherita|Four cheese|Arrabbiata|pesto|Mushroom linguine/.test(name),
                spice: index < 5 ? (index === 3 ? 3 : i % 3) : 0,
                featured: i === 0,
                image: index === 4 && [1, 2, 4].includes(i) ? 7 : cold && i % 2 ? 8 : index,
                price: (price + i * 60) * 100,
                groups: { create: groups },
              },
            })
            dishes.push({ ...dish, category })
          }
        }
        const visits: Prisma.DiningSessionCreateManyInput[] = [],
          orders: Prisma.OrderCreateManyInput[] = [],
          lines: Prisma.OrderItemCreateManyInput[] = [],
          mods: Prisma.OrderItemModifierCreateManyInput[] = [],
          history: Prisma.OrderStatusHistoryCreateManyInput[] = [],
          bills: Prisma.BillCreateManyInput[] = [],
          payments: Prisma.PaymentCreateManyInput[] = [],
          feedback: Prisma.FeedbackCreateManyInput[] = [],
          requests: Prisma.ServiceRequestCreateManyInput[] = []
        for (let d = 90; d >= -1; d--) {
          const active = d < 0
          const count = active ? 4 : 4 + rand(5) + (d % 7 === 0 ? 4 : 0)
          for (let n = 0; n < count; n++) {
            const createdAt = active
              ? shift(new Date(), -4 - n * 5)
              : shift(new Date(day(Date.now() - d * 86400000) + 'T11:00:00+05:00'), n * 54 + rand(25))
            if (!active && +createdAt > Date.now() - 3600000) continue
            const visitId = randomUUID(),
              orderId = randomUUID(),
              billId = randomUUID()
            const status: Stage = active ? stages[n] : 'COMPLETED'
            const first = dishes[rand(5) * 5 + (rand(3) ? 0 : rand(5))]
            const selected = [first, dishes[25 + rand(5)]]
            if (rand(3) === 1) selected.push(dishes[30 + rand(5)])
            const prep = first.minutes + rand(7) - 3,
              confirmed = 1 + rand(3)
            const times = [
              0,
              confirmed,
              confirmed + 1,
              confirmed + 1 + prep,
              confirmed + 4 + prep,
              confirmed + 20 + prep,
            ]
            const closedAt = active ? null : shift(createdAt, times[5])
            visits.push({
              id: visitId,
              tableId: tables[n % 10].id,
              createdAt: shift(createdAt, -3),
              closedAt,
            })
            const quantity = 1 + rand(2)
            const totals = charges(
              selected.reduce((s, x) => s + x.price * quantity, 0),
              b,
            )
            orders.push({
              id: orderId,
              visitId,
              key: randomUUID(),
              createdAt,
              status,
              minutes: first.minutes,
              ...totals,
              updatedAt: closedAt ?? createdAt,
            })
            for (const dish of selected) {
              const lineId = randomUUID()
              lines.push({
                id: lineId,
                orderId,
                menuItemId: dish.id,
                name: dish.name,
                category: dish.category,
                quantity,
                unitPrice: dish.price,
                ready: !active || n === 3,
                createdAt,
              })
              mods.push({ orderItemId: lineId, name: 'Size · Regular', price: 0, createdAt })
            }
            for (let step = 0; step <= (active ? n : 5); step++)
              history.push({
                orderId,
                status: stages[step],
                createdAt: shift(createdAt, active ? step * 2 : times[step]),
              })
            if (closedAt) {
              const method = Object.values(Method)[rand(3)]
              bills.push({ id: billId, visitId, method, ...totals, createdAt: shift(closedAt, -3) })
              payments.push({
                billId,
                staffId: users[3].id,
                amount: totals.total,
                method,
                createdAt: closedAt,
              })
              if (rand(3) === 0)
                feedback.push({
                  visitId,
                  overall: rand(2) ? 5 : 3 + rand(3),
                  food: 4 + rand(2),
                  service: 3 + rand(3),
                  comment: [
                    'Loved the fresh lime.',
                    'The table ordering was easy.',
                    'A little more spice next time.',
                    '',
                  ][rand(4)],
                  createdAt: closedAt,
                })
              if (rand(2))
                requests.push({
                  visitId,
                  type: 'Water',
                  createdAt,
                  resolvedAt: shift(createdAt, rand(4) + 1),
                  waiterId: users[3].id,
                  status: 'RESOLVED',
                })
            } else if (n === 1 || n === 2)
              requests.push({ visitId, type: n === 1 ? 'Water' : 'Cutlery', createdAt })
          }
        }
        await t.diningSession.createMany({ data: visits })
        await t.order.createMany({ data: orders })
        await t.orderItem.createMany({ data: lines })
        await t.orderItemModifier.createMany({ data: mods })
        await t.orderStatusHistory.createMany({ data: history })
        await t.bill.createMany({ data: bills })
        await t.payment.createMany({ data: payments })
        await t.feedback.createMany({ data: feedback })
        await t.serviceRequest.createMany({ data: requests })
        console.log(name, orders.length, 'orders', payments.length, 'payments')
      }
    },
    { timeout: 120000 },
  )
}
seed().finally(() => db.$disconnect())
