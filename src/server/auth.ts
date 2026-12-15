import { cookies } from 'next/headers'
import { z } from 'zod'
import { compare, hash } from 'bcryptjs'
import type { Plan } from '@prisma/client'
import { check, can, entitled, rolePath } from '../lib/core'
import { db, digest, token, type Tx } from './db'
const staffKey = 'ds_staff'
export const guestKey = (qr: string) => 'ds_guest_' + digest(qr).slice(0, 16)
export async function setCookie(key: string, value: string, hours = 12) {
  ;(await cookies()).set(key, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.APP_URL?.startsWith('https://'),
    path: '/',
    maxAge: hours * 3600,
  })
}
export async function rate(key: string, max: number) {
  const now = new Date()
  const k = digest(key + Math.floor(now.getTime() / 60000))
  const r = await db.rateLimit.upsert({
    where: { key: k },
    update: { hits: { increment: 1 } },
    create: { key: k, hits: 1, expires: new Date(+now + 120000) },
  })
  check(r.hits <= max, 'Please wait a minute before trying again.', 429)
  if (Math.random() < 0.02) await db.rateLimit.deleteMany({ where: { expires: { lt: now } } })
}
export const credentials = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(72),
})
export const password = z
  .string()
  .min(12)
  .max(72)
  .refine((s) => Buffer.byteLength(s) <= 72, 'Use at most 72 bytes')
export async function signIn(input: unknown) {
  const { email, password } = credentials.parse(input)
  await rate('auth:' + email, 8)
  const user = await db.user.findUnique({
    where: { email },
    include: {
      memberships: {
        where: { active: true, restaurant: { active: true } },
        include: { branch: { include: { subscription: true } } },
      },
    },
  })
  const valid = await compare(
    password,
    user?.hash ?? '$2b$12$Ugh9ybr9WTmXaoXPwj5hVOx8Cq2IkpFe9Vce2ji9CGITRM/DhyKha',
  )
  const membership = user?.memberships.find((m) => m.branch.subscription?.status === 'ACTIVE')
  check(
    user?.active && valid && (user.platform || membership),
    'Invalid credentials or inactive account',
    401,
  )
  const raw = token()
  await db.staffSession.create({
    data: { userId: user.id, digest: digest(raw), expires: new Date(Date.now() + 43200000) },
  })
  await setCookie(staffKey, raw)
  return { path: rolePath(user.platform ? 'ADMIN' : membership!.role), reset: user.mustReset }
}
export async function logout() {
  const jar = await cookies()
  await db.staffSession.deleteMany({ where: { digest: digest(jar.get(staffKey)?.value ?? '') } })
  jar.delete(staffKey)
  return { ok: true }
}
export async function identity(t: Tx = db, reset = false) {
  const session = await t.staffSession.findUnique({
    where: { digest: digest((await cookies()).get(staffKey)?.value ?? '') },
    include: {
      user: {
        include: {
          memberships: {
            where: { active: true, restaurant: { active: true } },
            include: { branch: { include: { restaurant: true, subscription: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
    },
  })
  check(session && session.expires > new Date() && session.user.active, 'Please sign in again', 401)
  const u = session.user
  check(reset || !u.mustReset, 'Change your temporary password', 401)
  return u
}
export async function changePassword(input: unknown) {
  const user = await identity(db, true)
  const data = z.object({ current: z.string().max(72), next: password }).parse(input)
  check(
    (await compare(data.current, user.hash)) && data.current !== data.next,
    'Check your current and new passwords',
    422,
  )
  await db.user.update({
    where: { id: user.id },
    data: { hash: await hash(data.next, 12), mustReset: false, sessions: { deleteMany: {} } },
  })
  return logout()
}
export async function access(
  t: Tx,
  branchId?: string,
  area: Parameters<typeof can>[1] = 'manage',
  tier: Plan = 'STARTER',
) {
  const u = await identity(t)
  const memberships = u.memberships.filter((m) => m.branch.subscription?.status === 'ACTIVE')
  const member = branchId ? memberships.find((m) => m.branchId === branchId) : memberships[0]
  check(member && can(member.role, area))
  const { branch, role } = member
  const sub = branch.subscription!
  check(entitled(sub.plan, tier), 'This feature requires ' + tier, 403)
  return {
    branch,
    role,
    sub,
    userId: u.id,
    name: u.name,
    branches: memberships
      .filter((m) => m.restaurantId === member.restaurantId && can(m.role, area))
      .map((m) => ({ id: m.branchId, name: m.branch.name })),
  }
}
export type Access = Awaited<ReturnType<typeof access>>
export async function audit(
  t: Tx,
  userId: string,
  branchId: string | null,
  action: string,
  subject?: string,
) {
  await t.auditLog.create({ data: { userId, branchId, action, subject } })
}
