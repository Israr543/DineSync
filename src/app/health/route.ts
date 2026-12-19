import { appVersion } from '@/config/version'
import { db } from '@/server/db'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`
    return Response.json({ ok: true, version: appVersion })
  } catch {
    return Response.json({ ok: false, version: appVersion }, { status: 503 })
  }
}
