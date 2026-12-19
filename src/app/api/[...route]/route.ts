import { Prisma } from '@prisma/client'
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { access, changePassword, logout, rate, signIn } from '@/server/auth'
import { db } from '@/server/db'
import { join, guestData, guestAction, operate, board, menu } from '@/server/dining'
import { Problem, check, id } from '@/lib/core'
import { metrics } from '@/server/metrics'
import { management } from '@/server/management'
type Context = { params: Promise<{ route: string[] }> }
async function dispatch(req: NextRequest, route: string[]) {
  const [scope, action] = route,
    params = req.nextUrl.searchParams
  const branch = params.get('branch') || undefined
  const write = req.method === 'POST'
  let input: unknown = {}
  if (write) {
    const origin = req.headers.get('origin')
    check(
      origin &&
        origin === new URL(process.env.APP_URL || req.nextUrl.origin).origin &&
        req.headers.get('content-type')?.startsWith('application/json'),
      'Invalid request origin',
      403,
    )
    check(Number(req.headers.get('content-length')) <= 65536, 'Request too large', 413)
    const raw = await req.text()
    check(raw.length <= 65536, 'Request too large', 413)
    try {
      input = JSON.parse(raw)
    } catch {
      throw new Problem('Invalid JSON')
    }
    const client =
      process.env.TRUST_PROXY === 'true'
        ? req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
        : 'local'
    if (['login', 'demo', 'guest', 'password'].includes(scope))
      await rate(scope + client, scope === 'demo' ? 8 : scope === 'login' ? 40 : 150)
    if (scope === 'login') return signIn(input)
    if (scope === 'logout') return logout()
    if (scope === 'password') return changePassword(input)
    if (scope === 'demo') {
      const data = z
        .object({
          name: z.string().trim().min(2).max(100),
          restaurant: z.string().trim().min(2).max(120),
          email: z.string().trim().email().max(254),
        })
        .parse(input)
      await db.demoRequest.create({ data })
      return { ok: true }
    }
  }
  if (scope === 'guest') {
    const qr = id.parse(params.get('qr'))
    if (!write) return guestData(qr, action !== 'poll')
    if (action === 'join' || action === 'fresh') return join(qr, action === 'fresh')
    return guestAction(qr, action, input)
  }
  if (scope === 'staff') {
    if (write) return operate(id.parse(branch), action, input)
    if (action === 'menu') {
      const a = await access(db, branch, 'floor', 'PROFESSIONAL')
      return menu(db, a.branch.id)
    }
    return board(branch, action === 'kitchen')
  }
  return management(scope, action, branch, params, write, input)
}
async function handle(req: NextRequest, ctx: Context) {
  const { route } = await ctx.params
  const label = ['guest', 'staff', 'admin', 'manage', 'login', 'demo', 'password', 'logout'].includes(
    route[0],
  )
    ? route[0]
    : 'other'
  const end = metrics.latency.startTimer({ route: label })
  let res: Response
  try {
    const data = await dispatch(req, route)
    res = data instanceof Response ? data : Response.json(data)
  } catch (e) {
    const conflict =
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2003', 'P2025', 'P2034'].includes(e.code)
    const status = e instanceof Problem ? e.code : e instanceof z.ZodError ? 422 : conflict ? 409 : 500
    if (status === 500)
      console.error(
        JSON.stringify({
          error: e instanceof Error ? e.name : 'unknown',
          code: e instanceof Prisma.PrismaClientKnownRequestError ? e.code : undefined,
          route: label,
        }),
      )
    res = Response.json(
      {
        error:
          e instanceof Problem
            ? e.message
            : e instanceof z.ZodError
              ? e.issues[0].path.join('.') + ' · ' + e.issues[0].message
              : conflict
                ? 'Record changed, in use or already exists'
                : 'Unable to complete this operation',
      },
      { status },
    )
  }
  res.headers.set('Cache-Control', 'private, no-store')
  metrics.request.inc({ route: label, status: String(res.status) })
  console.log(
    JSON.stringify({
      route: label,
      method: req.method,
      status: res.status,
      ms: Math.round(end() * 1000),
    }),
  )
  return res
}
export { handle as GET, handle as POST }
