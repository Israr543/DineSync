import { Prisma, PrismaClient } from '@prisma/client'
import { randomBytes, createHash } from 'node:crypto'
const globalDB = globalThis as unknown as { db?: PrismaClient }
export const db = (globalDB.db ??= new PrismaClient())
export const token = () => randomBytes(32).toString('base64url')
export const digest = (v: string) => createHash('sha256').update(v).digest('hex')
export type Tx = Prisma.TransactionClient
export async function transaction<T>(run: (t: Tx) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(run, { isolationLevel: 'Serializable', timeout: 15000 })
    } catch (e) {
      if (
        !(e instanceof Prisma.PrismaClientKnownRequestError) ||
        !['P2034', 'P2002'].includes(e.code) ||
        attempt >= 3
      )
        throw e
    }
  }
}
