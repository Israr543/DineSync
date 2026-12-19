import { db } from '@/server/db'
import { redirect, notFound } from 'next/navigation'
export const dynamic = 'force-dynamic'
export async function GET() {
  if (process.env.DEMO_MODE !== 'true') notFound()
  const table = await db.table.findFirst({
    where: {
      active: true,
      branch: { restaurant: { demo: true, active: true }, subscription: { status: 'ACTIVE' } },
    },
    orderBy: [{ branch: { name: 'desc' } }, { name: 'desc' }],
  })
  if (!table) notFound()
  redirect('/dine/' + table.token)
}
