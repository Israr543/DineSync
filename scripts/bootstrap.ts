import 'dotenv/config'
import { hash } from 'bcryptjs'
import { db, transaction } from '../src/server/db'
import { z } from 'zod'
async function main() {
  const email = z.string().email().toLowerCase().parse(process.env.ADMIN_EMAIL)
  const pw = z
    .string()
    .min(16)
    .refine((v) => Buffer.byteLength(v) <= 72)
    .parse(process.env.ADMIN_INITIAL_PASSWORD)
  const digest = await hash(pw, 12)
  await transaction(async (t) => {
    if (await t.user.count()) throw Error('Initialize only an empty database')
    await t.subscriptionPlan.createMany({
      data: [
        { code: 'STARTER', monthly: 299900 },
        { code: 'PROFESSIONAL', monthly: 599900 },
        { code: 'PREMIUM', monthly: 999900 },
      ],
      skipDuplicates: true,
    })
    await t.user.create({
      data: { name: 'Platform administrator', email, hash: digest, mustReset: true, platform: true },
    })
  })
}
main().finally(() => db.$disconnect())
